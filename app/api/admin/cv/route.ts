import { NextResponse } from "next/server";
import { z } from "zod";
import { exportDraft, resolveDocument } from "@/lib/exports";
import { getSystemFontAvailability } from "@/lib/fonts";
import { aiInput, suggest } from "@/lib/integrations";
import {
  blankProfile,
  documentData,
  profile,
  uuid,
  type Draft,
  type Profile,
  type Template,
} from "@/lib/model";
import { ownerCvId } from "@/lib/owner";
import {
  answer,
  checkOrigin,
  Problem,
  serviceClient,
  session,
  settings,
} from "@/lib/server";

const ownerCommand = z.discriminatedUnion("op", [
  z.object({ op: z.literal("profile"), data: profile }),
  z.object({
    op: z.literal("save"),
    id: uuid.optional(),
    revision: z.number().int().min(0).optional(),
    data: documentData,
  }),
  z.object({ op: z.literal("delete"), id: uuid }),
  z.object({ op: z.literal("export"), id: uuid, requestId: uuid }),
  z.object({ op: z.literal("ai"), data: aiInput }),
]);

export async function GET() {
  try {
    const { db, user } = await session(true);
    const catalogue = serviceClient();
    const results = await Promise.all([
      db
        .from("documents")
        .select("id,data,revision,updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .returns<Draft[]>(),
      db
        .from("profile_entries")
        .select("content")
        .eq("user_id", user.id)
        .maybeSingle<{ content: Profile }>(),
      catalogue
        .from("templates")
        .select("*")
        .order("version", { ascending: false })
        .returns<Template[]>(),
      db
        .from("exports")
        .select("id,snapshot,created_at,is_free")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false }),
    ]);
    for (const result of results) if (result.error) throw result.error;
    const [documents, bank, templates, exports] = results;
    const primaryCvId = ownerCvId(user.id);
    const bankProfile = bank.data?.content ?? blankProfile;
    const primaryDraft = documents.data?.find(
      (doc) => doc.id === primaryCvId,
    );
    const ownerName =
      bankProfile.name.trim() ||
      primaryDraft?.data.profile.name.trim() ||
      process.env.OWNER_DISPLAY_NAME?.trim() ||
      user.email ||
      "Owner";

    return NextResponse.json(
      {
        email: user.email ?? "",
        ownerName,
        primaryCvId,
        documents: documents.data ?? [],
        profile: bankProfile,
        templates: templates.data ?? [],
        exports: exports.data ?? [],
        ai: settings().ai,
        fonts: getSystemFontAvailability(),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const cmd = ownerCommand.parse(await request.json());
    const { db, user } = await session(true);

    switch (cmd.op) {
      case "profile": {
        const result = await db
          .from("profile_entries")
          .upsert({ user_id: user.id, content: cmd.data });
        if (result.error) throw result.error;
        break;
      }
      case "save": {
        if (cmd.id && cmd.revision === undefined)
          throw new Problem(400, "INVALID_INPUT");
        const update = cmd.id
          ? db
              .from("documents")
              .update({
                data: cmd.data,
                revision: cmd.revision! + 1,
                updated_at: new Date().toISOString(),
              })
              .eq("id", cmd.id)
              .eq("user_id", user.id)
              .eq("revision", cmd.revision!)
          : db
              .from("documents")
              .insert({ user_id: user.id, data: cmd.data });
        const saved = await update
          .select("id,data,revision,updated_at")
          .maybeSingle();
        if (saved.error) throw saved.error;
        if (!saved.data) throw new Problem(409, "DRAFT_CONFLICT");
        return NextResponse.json(saved.data);
      }
      case "delete": {
        const result = await db
          .from("documents")
          .delete()
          .eq("id", cmd.id)
          .eq("user_id", user.id);
        if (result.error) throw result.error;
        break;
      }
      case "export": {
        const exportId = await exportDraft(user.id, true, cmd.requestId, () =>
          resolveDocument(db, true, cmd.id, user.id),
        );
        return NextResponse.json({ id: exportId });
      }
      case "ai": {
        if (!settings().ai) throw new Problem(503, "AI_SETUP");
        const service = serviceClient();
        const quota = await service.rpc("reserve_ai", {
          p_user: user.id,
          p_free: 1000,
        });
        if (quota.error?.message.includes("AI_LIMIT"))
          throw new Problem(429, "AI_LIMIT");
        if (quota.error || !quota.data) throw quota.error ?? new Problem(500, "SERVER_ERROR");
        try {
          return NextResponse.json({ text: await suggest(cmd.data) });
        } catch (error) {
          await service
            .from("ai_usage")
            .delete()
            .eq("id", quota.data)
            .eq("user_id", user.id);
          throw error;
        }
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return answer(error);
  }
}

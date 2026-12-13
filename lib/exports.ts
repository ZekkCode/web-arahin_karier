import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { documentData, template, type DocumentData } from "./model";
import { generatePdf } from "./pdf";
import { Problem, serviceClient, settings } from "./server";

export async function resolveDocument(
  db: SupabaseClient,
  owner: boolean,
  id: string,
  user: string,
) {
  const row = await db
    .from("documents")
    .select("data")
    .eq("id", id)
    .eq("user_id", user)
    .maybeSingle();
  if (row.error) throw row.error;
  if (!row.data) throw new Problem(404, "NOT_FOUND");
  const data = documentData.parse(row.data.data);
  if (data.kind === "cv") {
    const found = await (owner ? serviceClient() : db)
      .from("templates")
      .select("*")
      .eq("slug", data.template.slug)
      .eq("version", data.template.version)
      .maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) throw new Problem(409, "TEMPLATE_UNAVAILABLE");
    data.template = template.parse(found.data);
  }
  return data;
}

export async function exportDraft(
  user: string,
  owner: boolean,
  requestId: string,
  load: () => Promise<DocumentData>,
) {
  const service = serviceClient();
  const previous = await service
    .from("exports")
    .select("id")
    .eq("user_id", user)
    .eq("request_id", requestId)
    .maybeSingle();
  if (previous.error) throw previous.error;
  if (previous.data) return previous.data.id as string;
  const data = await load();
  const cfg = settings();
  const path = `${user}/exports/${crypto.randomUUID()}.pdf`;
  const files = service.storage.from("documents");
  const uploaded = await files.upload(path, await generatePdf(data), {
    contentType: "application/pdf",
  });
  if (uploaded.error) throw uploaded.error;
  const committed = await service
    .rpc("finalize_export", {
      p_user: user,
      p_request: requestId,
      p_path: path,
      p_snapshot: data,
      p_is_owner: owner,
      p_premium: data.kind === "cv" && data.template.premium,
      p_free_limit: cfg.freeLimit,
      p_separate: cfg.freeSeparate,
    })
    .single<{ export_id: string; object_path: string }>();

  if (committed.error) {
    // A network error can occur after the database committed. Leave the object in place
    // unless a durable rejection confirms that the row was never written.
    if (committed.error.message.includes("EXPORT_LIMIT")) {
      await files.remove([path]);
      throw new Problem(409, "EXPORT_LIMIT");
    }
    throw committed.error;
  }
  if (committed.data.object_path !== path) await files.remove([path]);
  return committed.data.export_id;
}

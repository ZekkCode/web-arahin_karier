import { NextResponse } from "next/server";
import { z } from "zod";
import { adminRoleUpsertInput, type AdminRoleRecord } from "@/lib/cms";
import { uuid } from "@/lib/model";
import {
  answer,
  checkOrigin,
  configured,
  Problem,
  recordAuditEvent,
  requireAdmin,
  serviceClient,
} from "@/lib/server";

const deleteSchema = z.object({ user_id: uuid });

export async function GET() {
  try {
    if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({
        setupMode: true,
        currentUserId: "local-owner",
        roles: [],
      });
    }

    const { user } = await requireAdmin("roles:manage");
    const server = serviceClient();
    const { data, error } = await server
      .from("admin_roles")
      .select("user_id,email,role,invited_by,created_at")
      .order("created_at", { ascending: true })
      .returns<AdminRoleRecord[]>();
    if (error) throw error;

    return NextResponse.json(
      {
        setupMode: false,
        currentUserId: user.id,
        roles: data ?? [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return answer(error);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const { user } = await requireAdmin("roles:manage");
    const body = adminRoleUpsertInput.parse(await request.json());
    const normalizedEmail = body.email.toLowerCase();

    const server = serviceClient();
    const { data: usersPage, error: listErr } = await server.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listErr) throw listErr;
    const match = usersPage.users.find(
      (candidate) => candidate.email?.toLowerCase() === normalizedEmail,
    );
    if (!match) {
      throw new Problem(404, "USER_NOT_FOUND");
    }
    if (match.id === user.id && body.role !== "owner") {
      throw new Problem(400, "CANNOT_DEMOTE_SELF");
    }

    const { data, error } = await server
      .from("admin_roles")
      .upsert(
        {
          user_id: match.id,
          email: normalizedEmail,
          role: body.role,
          invited_by: user.id,
        },
        { onConflict: "user_id" },
      )
      .select("user_id,email,role,invited_by,created_at")
      .single<AdminRoleRecord>();
    if (error) throw error;

    await recordAuditEvent({
      actorId: user.id,
      action: "admin_role_upsert",
      entityType: "admin_role",
      entityId: match.id,
      metadata: { email: normalizedEmail, role: body.role },
    });

    return NextResponse.json({ ok: true, item: data });
  } catch (error) {
    return answer(error);
  }
}

export async function DELETE(request: Request) {
  try {
    checkOrigin(request);
    const { user } = await requireAdmin("roles:manage");
    const body = deleteSchema.parse(await request.json());

    if (body.user_id === user.id) {
      throw new Problem(400, "CANNOT_REMOVE_SELF");
    }

    const server = serviceClient();
    const { error } = await server
      .from("admin_roles")
      .delete()
      .eq("user_id", body.user_id);
    if (error) throw error;

    await recordAuditEvent({
      actorId: user.id,
      action: "admin_role_delete",
      entityType: "admin_role",
      entityId: body.user_id,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return answer(error);
  }
}

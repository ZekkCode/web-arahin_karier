import { AdminShell } from "@/components/admin/admin-shell";
import { TeamManager } from "@/components/admin/team-manager";
import { getAdminPageContext } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

export default async function AdminTeamPage() {
  const ctx = await getAdminPageContext("/admin-ak/team", "roles:manage");
  return (
    <AdminShell
      lang={ctx.lang}
      role={ctx.role}
      email={ctx.email}
      setupMode={ctx.setupMode}
      denied={ctx.denied}
      mfaRequired={ctx.mfaRequired}
    >
      <TeamManager lang={ctx.lang} setupMode={ctx.setupMode} />
    </AdminShell>
  );
}

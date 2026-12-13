import { AdminDashboard } from "@/components/admin/admin-dashboard";
import { AdminShell } from "@/components/admin/admin-shell";
import { getAdminOrderRecapLinks, getAdminPageContext } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const ctx = await getAdminPageContext("/admin-ak", "dashboard:read");
  const recapLinks = await getAdminOrderRecapLinks();
  return (
    <AdminShell
      lang={ctx.lang}
      role={ctx.role}
      email={ctx.email}
      setupMode={ctx.setupMode}
      denied={ctx.denied}
      mfaRequired={ctx.mfaRequired}
    >
      <AdminDashboard
        lang={ctx.lang}
        role={ctx.role}
        setupMode={ctx.setupMode}
        recapLinks={recapLinks}
      />
    </AdminShell>
  );
}

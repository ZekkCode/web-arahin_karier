import { AdminShell } from "@/components/admin/admin-shell";
import { CmsManager } from "@/components/admin/cms-manager";
import { getAdminPageContext } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

export default async function AdminContentPage() {
  const ctx = await getAdminPageContext("/admin-ak/content", "content:read");
  return (
    <AdminShell
      lang={ctx.lang}
      role={ctx.role}
      email={ctx.email}
      setupMode={ctx.setupMode}
      denied={ctx.denied}
      mfaRequired={ctx.mfaRequired}
    >
      <CmsManager lang={ctx.lang} role={ctx.role} setupMode={ctx.setupMode} />
    </AdminShell>
  );
}

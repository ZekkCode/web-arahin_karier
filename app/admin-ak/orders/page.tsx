import { AdminShell } from "@/components/admin/admin-shell";
import { OrdersManager } from "@/components/admin/orders-manager";
import { getAdminOrderRecapLinks, getAdminPageContext } from "@/lib/admin-page";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const ctx = await getAdminPageContext("/admin-ak/orders", "orders:read");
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
      <OrdersManager
        lang={ctx.lang}
        role={ctx.role}
        setupMode={ctx.setupMode}
        recapLinks={recapLinks}
      />
    </AdminShell>
  );
}

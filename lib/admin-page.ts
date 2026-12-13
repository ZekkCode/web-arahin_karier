import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AdminOrderRecapLinks } from "@/components/admin/order-recap-links-card";
import {
  hasAdminPermission,
  type AdminPermission,
} from "./admin-auth";
import type { AdminRole } from "./cms";
import {
  configured,
  loopback,
  resolveAdminRole,
  sessionClient,
} from "./server";
import type { Locale } from "./model";

export type AdminPageContext = {
  lang: Locale;
  setupMode: boolean;
  denied: boolean;
  mfaRequired: boolean;
  role: AdminRole;
  email: string;
};

export async function getAdminPageContext(
  nextPath: string,
  requiredPermission: AdminPermission,
): Promise<AdminPageContext> {
  const lang: Locale =
    (await cookies()).get("arahin_locale")?.value === "en" ? "en" : "id";

  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return {
      lang,
      setupMode: true,
      denied: false,
      mfaRequired: false,
      role: "owner",
      email: "local-preview",
    };
  }

  const db = await sessionClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) {
    redirect(`/admin-ak/login?next=${encodeURIComponent(nextPath)}`);
  }

  const role = await resolveAdminRole(
    user.id,
    user.app_metadata.role === "owner",
  );

  if (!role || !hasAdminPermission(role, requiredPermission)) {
    return {
      lang,
      setupMode: false,
      denied: true,
      mfaRequired: false,
      role: role ?? "staff",
      email: user.email ?? "",
    };
  }

  if (role === "owner" && !loopback()) {
    const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || data?.currentLevel !== "aal2") {
      return {
        lang,
        setupMode: false,
        denied: true,
        mfaRequired: true,
        role,
        email: user.email ?? "",
      };
    }
  }

  return {
    lang,
    setupMode: false,
    denied: false,
    mfaRequired: false,
    role,
    email: user.email ?? "",
  };
}

export function getAdminOrderRecapLinks(): AdminOrderRecapLinks {
  return {
    accountEmail:
      process.env.ADMIN_GOOGLE_ACCOUNT?.trim() || "arahkaryavisual@gmail.com",
    spreadsheetUrl:
      process.env.ADMIN_GOOGLE_SHEET_URL?.trim() ||
      "https://docs.google.com/spreadsheets/d/1nYWduJS6eqlf8eMtWdHOw53hi5Wk9xBeFCaaKac_nqU/edit",
    formPublicUrl:
      process.env.NEXT_PUBLIC_GOOGLE_FORM_URL?.trim() ||
      "https://docs.google.com/forms/d/e/1FAIpQLScyjNaqBQ4LO5szaxpYtZOhgAhXsogmWcJLH8Tt3AXSERphOQ/viewform",
    formEditUrl:
      process.env.ADMIN_GOOGLE_FORM_EDIT_URL?.trim() ||
      "https://docs.google.com/forms/d/1323Qr4kwG6uh2viwxmUaoo3xGWEeM5FeReOYDu_y-Og/edit",
    appsScriptUrl:
      process.env.ADMIN_APPS_SCRIPT_URL?.trim() ||
      "https://script.google.com/home/projects/18UoGWyPZcxMMaj2PMmKBgJkGUt0nllgFr0wJdraWccKrJ7MDadodAP0L/edit",
    webhookConfigured: Boolean(
      process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() &&
        process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim(),
    ),
  };
}

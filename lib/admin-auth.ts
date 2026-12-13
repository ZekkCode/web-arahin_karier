import type { AdminRole } from "./cms";

export type AdminPermission =
  | "dashboard:read"
  | "content:read"
  | "content:write"
  | "pricing:write"
  | "orders:read"
  | "orders:write"
  | "orders:confirm"
  | "impact:write"
  | "roles:manage"
  | "integrations:write"
  | "owner-cv:access"
  | "audit:read";

const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  owner: [
    "dashboard:read",
    "content:read",
    "content:write",
    "pricing:write",
    "orders:read",
    "orders:write",
    "orders:confirm",
    "impact:write",
    "roles:manage",
    "integrations:write",
    "owner-cv:access",
    "audit:read",
  ],
  editor: [
    "dashboard:read",
    "content:read",
    "content:write",
    "audit:read",
  ],
  staff: [
    "dashboard:read",
    "content:read",
    "orders:read",
    "orders:write",
    "impact:write",
    "audit:read",
  ],
};

export function hasAdminPermission(
  role: AdminRole | null | undefined,
  permission: AdminPermission,
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canManageContent(role: AdminRole | null | undefined): boolean {
  return hasAdminPermission(role, "content:write");
}

export function canManagePricing(role: AdminRole | null | undefined): boolean {
  return hasAdminPermission(role, "pricing:write");
}

export function canManageOrders(role: AdminRole | null | undefined): boolean {
  return hasAdminPermission(role, "orders:write");
}

export function canConfirmPayment(role: AdminRole | null | undefined): boolean {
  return hasAdminPermission(role, "orders:confirm");
}

export function canManageRoles(role: AdminRole | null | undefined): boolean {
  return hasAdminPermission(role, "roles:manage");
}

export function canAccessOwnerCv(role: AdminRole | null | undefined): boolean {
  return hasAdminPermission(role, "owner-cv:access");
}

export function getRoleLabel(role: AdminRole, lang: "id" | "en"): string {
  if (role === "owner") return lang === "en" ? "Owner" : "Owner";
  if (role === "editor") return lang === "en" ? "Content Editor" : "Editor Konten";
  return lang === "en" ? "Operations Staff" : "Staf Operasional";
}

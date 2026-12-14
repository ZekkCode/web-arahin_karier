"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminToast } from "./admin-toast";
import { getRoleLabel } from "@/lib/admin-auth";
import type { AdminRole, AdminRoleRecord } from "@/lib/cms";
import { loadLocalTeamRoles, saveLocalTeamRoles } from "@/lib/local-demo-store";
import { tr, type Locale } from "@/lib/model";

export function TeamManager({
  lang,
  setupMode,
}: {
  lang: Locale;
  setupMode: boolean;
}) {
  const [roles, setRoles] = useState<AdminRoleRecord[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRole>("editor");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const t = (id: string, en: string) => tr(lang, id, en);

  const applyRolesData = useCallback(
    (body: { currentUserId: string; roles: AdminRoleRecord[] }) => {
      setCurrentUserId(body.currentUserId);
      setRoles(setupMode ? loadLocalTeamRoles() : body.roles);
    },
    [setupMode],
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/roles", { cache: "no-store" });
    if (!res.ok) return;
    applyRolesData(await res.json());
  }, [applyRolesData]);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/roles", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (active && body) applyRolesData(body);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyRolesData]);

  async function saveRole(event: React.FormEvent) {
    event.preventDefault();
    if (setupMode) {
      const normalized = email.trim().toLowerCase();
      if (!normalized) return;
      const existing = roles.find((r) => r.email.toLowerCase() === normalized);
      const next: AdminRoleRecord[] = existing
        ? roles.map((r) =>
            r.email.toLowerCase() === normalized ? { ...r, role } : r,
          )
        : [
            ...roles,
            {
              user_id:
                typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                  ? crypto.randomUUID()
                  : `local-role-${Date.now()}`,
              email: normalized,
              role,
              invited_by: currentUserId || "local-owner",
              created_at: new Date().toISOString(),
            },
          ];
      setRoles(next);
      saveLocalTeamRoles(next);
      setEmail("");
      setStatus(t("Role admin tersimpan (mode lokal).", "Admin role saved (local mode)."));
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(
          data.error === "USER_NOT_FOUND"
            ? t(
                "Email belum terdaftar sebagai akun user. Minta pengguna mendaftar terlebih dahulu.",
                "Email not registered yet. Ask the user to sign up first.",
              )
            : t("Gagal menyimpan role admin.", "Failed to save admin role."),
        );
      } else {
        setEmail("");
        setStatus(t("Role admin tersimpan.", "Admin role saved."));
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeRole(userId: string) {
    if (setupMode) {
      if (userId === currentUserId) return;
      const next = roles.filter((r) => r.user_id !== userId);
      setRoles(next);
      saveLocalTeamRoles(next);
      setStatus(t("Akses admin dicabut (mode lokal).", "Admin access revoked (local mode)."));
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/admin/roles", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId }),
      });
      if (res.ok) {
        setStatus(t("Akses admin dicabut.", "Admin access revoked."));
        await load();
      } else {
        setStatus(t("Gagal mencabut akses.", "Failed to revoke access."));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>{t("Tim & Role Admin", "Admin Team & Roles")}</h1>
          <p className="admin-page-sub">
            {t(
              "Atur akses multi-role (Owner, Editor Konten, Staf Operasional) dengan kontrol izin sisi server.",
              "Manage multi-role access (Owner, Content Editor, Operations Staff) with server-side RBAC.",
            )}
          </p>
        </div>
      </div>

      {status && (
        <div className="admin-setup-banner" role="status">
          {status}
        </div>
      )}

      <section className="admin-card">
        <div className="admin-card-head">
          <h2>{t("Tambah / Ubah Role Admin", "Add / Update Admin Role")}</h2>
        </div>
        <form onSubmit={saveRole} className="admin-form-grid">
          <div className="admin-field">
            <label htmlFor="admin-role-email">
              {t("Email Akun Terdaftar", "Registered Account Email")}
            </label>
            <input
              id="admin-role-email"
              type="email"
              required
              disabled={busy}
              placeholder="nama@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="admin-field">
            <label htmlFor="admin-role-select">{t("Role", "Role")}</label>
            <select
              id="admin-role-select"
              disabled={busy}
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
            >
              <option value="editor">{getRoleLabel("editor", lang)}</option>
              <option value="staff">{getRoleLabel("staff", lang)}</option>
              <option value="owner">{getRoleLabel("owner", lang)}</option>
            </select>
          </div>
          <div className="is-full admin-actions-row" style={{ marginTop: 0 }}>
            <button
              type="submit"
              className="admin-mini-btn is-primary"
              disabled={busy}
            >
              {t("Simpan role", "Save role")}
            </button>
          </div>
        </form>
      </section>

      <section className="admin-card">
        <div className="admin-card-head">
          <h2>{t("Daftar Admin Aktif", "Active Admin Members")}</h2>
        </div>
        {roles.length === 0 ? (
          <p className="admin-page-sub">
            {t(
              "Belum ada tambahan anggota di tabel admin_roles (owner utama tetap aktif via app_metadata).",
              "No additional members in admin_roles yet (primary owner remains active via app_metadata).",
            )}
          </p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>{t("Ditambahkan", "Added")}</th>
                  <th>{t("Aksi", "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((row) => (
                  <tr key={row.user_id}>
                    <td>{row.email}</td>
                    <td>
                      <span className="admin-status-badge is-live">
                        {getRoleLabel(row.role, lang)}
                      </span>
                    </td>
                    <td>{new Date(row.created_at).toLocaleDateString("id-ID")}</td>
                    <td>
                      <button
                        type="button"
                        className="admin-mini-btn is-danger"
                        disabled={
                          busy || row.user_id === currentUserId
                        }
                        onClick={() => void removeRole(row.user_id)}
                      >
                        {t("Cabut akses", "Revoke")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <div className="admin-card-head">
          <h2>{t("Matriks Izin Role", "Role Permission Matrix")}</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Area", "Area")}</th>
                <th>Owner</th>
                <th>{getRoleLabel("editor", lang)}</th>
                <th>{getRoleLabel("staff", lang)}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{t("Testimoni, FAQ, Logo, Teks Landing", "Testimonials, FAQs, Logos, Copy")}</td>
                <td>CRUD Penuh</td>
                <td>CRUD Penuh</td>
                <td>Baca</td>
              </tr>
              <tr>
                <td>{t("Harga Paket, No. WA, Template & Plan", "Pricing, WA Number, Templates & Plans")}</td>
                <td>CRUD Penuh</td>
                <td>-</td>
                <td>-</td>
              </tr>
              <tr>
                <td>{t("Antrean Pesanan & Catatan Dampak", "Order Queue & Impact Records")}</td>
                <td>CRUD Penuh</td>
                <td>-</td>
                <td>CRUD Penuh</td>
              </tr>
              <tr>
                <td>{t("Konfirmasi Bayar, Tim & CV Owner", "Payment Confirm, Team & Owner CV")}</td>
                <td>Penuh</td>
                <td>-</td>
                <td>-</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <AdminToast
        lang={lang}
        busy={busy}
        message={status}
        onDismiss={() => setStatus("")}
      />
    </div>
  );
}

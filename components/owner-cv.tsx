"use client";

import "@/app/workspace.css";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText,
  FolderOpen,
  LayoutDashboard,
  UserCircle2,
  Briefcase,
} from "lucide-react";
import {
  newDraft,
  tr,
  type DocumentData,
  type Draft,
  type Locale,
  type OwnerCvData,
} from "@/lib/model";
import { Mfa } from "./app";
import {
  adminCv,
  auth,
  DownloadIcon,
  LanguageToggle,
  message,
  Notice,
} from "./common";
import {
  EditorSkeleton,
  TabSectionSkeleton,
  WorkspaceSkeleton,
} from "./skeleton";

const Bank = dynamic(
  () => import("./editor").then((mod) => ({ default: mod.Bank })),
  { ssr: false, loading: () => <TabSectionSkeleton /> },
);
const Editor = dynamic(
  () => import("./editor").then((mod) => ({ default: mod.Editor })),
  { ssr: false, loading: () => <EditorSkeleton /> },
);

type OwnerTab = "cv" | "list" | "bank";

export function OwnerCvStudio({
  initialLang,
  serverDenied = false,
  email: initialEmail = "",
}: {
  initialLang: Locale;
  serverDenied?: boolean;
  email?: string;
}) {
  const router = useRouter();
  const [lang, setLang] = useState<Locale>(initialLang);
  const [tab, setTab] = useState<OwnerTab>("cv");
  const [data, setData] = useState<OwnerCvData | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [screenState, setScreenState] = useState<
    "loading" | "denied" | "mfa" | "ready" | "error"
  >(serverDenied ? "denied" : "loading");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const flush = useRef<(() => Promise<unknown>) | null>(null);
  const langRef = useRef(initialLang);
  const t = (id: string, en: string) => tr(lang, id, en);
  const brand = "Arahin Karier";

  const load = useCallback(async () => {
    const next = await adminCv<OwnerCvData>();
    setData(next);
    setSelectedId((current) => {
      if (current && next.documents.some((doc) => doc.id === current)) {
        return current;
      }
      const primary = next.documents.find(
        (doc) => doc.id === next.primaryCvId,
      );
      if (primary) return primary.id;
      return next.documents.find((doc) => doc.data.kind === "cv")?.id ?? null;
    });
    return next;
  }, []);

  const connect = useCallback(async () => {
    if (serverDenied) {
      setScreenState("denied");
      return;
    }
    try {
      await load();
      setScreenState("ready");
      setStatus("");
    } catch (error) {
      if (error instanceof Error && error.message === "SIGN_IN") {
        router.replace("/?login=1&next=%2Fadmin%2Fcv");
        return;
      }
      if (error instanceof Error && error.message === "MFA_REQUIRED") {
        setScreenState("mfa");
        return;
      }
      if (error instanceof Error && error.message === "OWNER_REQUIRED") {
        setScreenState("denied");
        return;
      }
      setScreenState("error");
      setStatus(message(error, langRef.current));
    }
  }, [load, router, serverDenied]);

  useEffect(() => {
    const timer = window.setTimeout(() => void connect(), 0);
    return () => window.clearTimeout(timer);
  }, [connect]);

  function chooseLanguage(value: Locale) {
    langRef.current = value;
    setLang(value);
    document.documentElement.lang = value;
    document.title =
      value === "id" ? "CV Saya · Arahin Karier" : "My CV · Arahin Karier";
    document.cookie = `arahin_locale=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }

  async function logout() {
    try {
      if (flush.current) await flush.current();
      await auth({ mode: "logout" });
      router.push("/");
    } catch (error) {
      setStatus(message(error, lang));
    }
  }

  const registerFlush = useCallback(
    (callback: (() => Promise<unknown>) | null) => {
      flush.current = callback;
    },
    [],
  );

  async function switchTab(nextTab: OwnerTab) {
    if (nextTab === tab) return;
    try {
      if (flush.current) await flush.current();
      if (tab === "cv") await load();
      setStatus("");
      setTab(nextTab);
    } catch (error) {
      setStatus(message(error, lang));
    }
  }

  function openDraft(draft: Draft) {
    setSelectedId(draft.id);
    setTab("cv");
    setStatus("");
  }

  async function create(kind: DocumentData["kind"], source?: Draft) {
    if (!data || busy) return;
    setBusy(true);
    setStatus("");
    try {
      if (flush.current) await flush.current();
      const next = source
        ? {
            ...source.data,
            title: `${source.data.title.slice(0, 230)} · ${t("Salinan", "Copy")}`,
          }
        : newDraft(kind, lang, data.profile);
      if (!source && kind === "cv") {
        const catalog = data.templates.filter(
          (item) =>
            item.published &&
            !data.templates.some(
              (other) =>
                other.slug === item.slug && other.version > item.version,
            ),
        );
        next.template =
          catalog.find((item) => item.slug === "classic") ??
          catalog[0] ??
          next.template;
      }
      const saved = await adminCv<Draft>({ op: "save", data: next });
      await load();
      openDraft(saved);
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busy || !confirm(t("Hapus draf ini?", "Delete this draft?"))) return;
    setBusy(true);
    setStatus("");
    try {
      await adminCv({ op: "delete", id });
      await load();
    } catch (error) {
      setStatus(message(error, lang));
    } finally {
      setBusy(false);
    }
  }

  const activeDraft =
    data?.documents.find((doc) => doc.id === selectedId) ?? null;

  return (
    <>
      <header className="site-header">
        <Link className="wordmark" href="/">
          {brand}
        </Link>
        <div className="header-actions">
          {data && <span className="muted">{data.ownerName}</span>}
          <LanguageToggle lang={lang} onChange={chooseLanguage} />
          {(screenState === "ready" || screenState === "denied") && (
            <button type="button" className="quiet" onClick={() => void logout()}>
              {t("Keluar", "Sign out")}
            </button>
          )}
        </div>
      </header>

      {screenState === "loading" && (
        <main>
          <WorkspaceSkeleton />
        </main>
      )}

      {screenState === "mfa" && (
        <main>
          <Mfa lang={lang} refresh={connect} logout={logout} />
        </main>
      )}

      {screenState === "denied" && (
        <main className="content narrow">
          <h1>{t("Akses ditolak", "Access denied")}</h1>
          <Notice>
            {t(
              "Halaman Admin → CV Saya hanya dapat diakses oleh akun owner yang terverifikasi.",
              "The Admin → My CV page is restricted to the verified owner account.",
            )}
          </Notice>
          {initialEmail && <p className="muted">{initialEmail}</p>}
          <div className="action-row">
            <Link className="button outline" href="/?view=docs">
              {t("Kembali ke ruang kerja", "Back to workspace")}
            </Link>
          </div>
        </main>
      )}

      {screenState === "error" && (
        <main className="content narrow">
          <h1>{t("CV Saya", "My CV")}</h1>
          <Notice>{status}</Notice>
          <div className="action-row">
            <Link className="button outline" href="/">
              {t("Kembali ke beranda", "Back to home")}
            </Link>
          </div>
        </main>
      )}

      {screenState === "ready" && data && (
        <div className="workspace-shell">
          <aside className="sidebar">
            <div className="sidebar-stack">
              <nav aria-label="Admin">
                <p className="sidebar-heading">Admin</p>
                <button
                  type="button"
                  className={tab === "cv" ? "nav-current" : ""}
                  aria-current={tab === "cv" ? "page" : undefined}
                  onClick={() => void switchTab("cv")}
                >
                  <FileText size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{t("CV Saya", "My CV")}</span>
                </button>
                <button
                  type="button"
                  className={tab === "list" ? "nav-current" : ""}
                  aria-current={tab === "list" ? "page" : undefined}
                  onClick={() => void switchTab("list")}
                >
                  <FolderOpen size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{t("Draf & PDF Pribadi", "Private Drafts & PDFs")}</span>
                </button>
                <button
                  type="button"
                  className={tab === "bank" ? "nav-current" : ""}
                  aria-current={tab === "bank" ? "page" : undefined}
                  onClick={() => void switchTab("bank")}
                >
                  <UserCircle2 size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{t("Bank profil", "Profile bank")}</span>
                </button>
              </nav>
              <nav aria-label={t("Ruang kerja", "Workspace")}>
                <p className="sidebar-heading">
                  {t("Operasional", "Operations")}
                </p>
                <Link href="/admin-ak">
                  <LayoutDashboard size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{t("Panel Admin & Pesanan", "Admin & Orders")}</span>
                </Link>
                <Link href="/?view=docs">
                  <Briefcase size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{t("Ruang Kerja Dokumen", "Document Workspace")}</span>
                </Link>
              </nav>
            </div>
            <p className="sidebar-account" title={`${data.ownerName} · ${data.email}`}>
              {data.ownerName} · {data.email}
            </p>
          </aside>

          <main className="workspace-main">
            <Notice>{status}</Notice>

            {tab === "cv" && !activeDraft && (
              <div className="content narrow">
                <div className="page-heading">
                  <div>
                    <h1>
                      {t("CV Saya", "My CV")} · {data.ownerName}
                    </h1>
                    <p className="muted">
                      {t(
                        "Draf CV personal belum diimpor ke database lokal ini.",
                        "Your personal CV seed has not been imported into this local database yet.",
                      )}
                    </p>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void create("cv")}
                    >
                      {t("Buat CV", "New CV")}
                    </button>
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={() => void create("letter")}
                    >
                      {t("Buat surat lamaran", "New cover letter")}
                    </button>
                  </div>
                </div>
                <section className="form-panel">
                  <h2>
                    {t(
                      "Cara mengimpor CV personal di lokal",
                      "How to import your personal CV locally",
                    )}
                  </h2>
                  <p className="plain-text">
                    {t(
                      "1. Pastikan berkas seed personal tersedia di folder private lokal sesuai README.md.\n2. Untuk setup admin baru, jalankan: npm run owner\n3. Untuk akun admin lokal yang sudah ada, jalankan: npm run owner -- --import-cv\n4. Muat ulang halaman /admin/cv untuk membuka draf CV utama hasil impor.",
                      "1. Ensure your local personal seed file is placed in the private folder per README.md.\n2. For a new owner setup, run: npm run owner\n3. For an existing local owner account, run: npm run owner -- --import-cv\n4. Reload /admin/cv to open the imported Classic ATS primary draft.",
                    )}
                  </p>
                </section>
              </div>
            )}

            {tab === "cv" && activeDraft && (
              <>
                <Editor
                  key={activeDraft.id}
                  initial={activeDraft}
                  lang={lang}
                  templates={data.templates}
                  ai={data.ai}
                  bank={data.profile}
                  fonts={data.fonts}
                  apiPath="/api/admin/cv"
                  refresh={async () => {
                    await load();
                  }}
                  onDraft={openDraft}
                  registerFlush={registerFlush}
                />
                <div className="content">
                  <section className="rows">
                    <div className="page-heading compact">
                      <h2>
                        {t("Draf pribadi", "Private drafts")} · {data.ownerName}
                      </h2>
                      <div className="action-row">
                        <button
                          type="button"
                          className="outline"
                          disabled={busy}
                          onClick={() => void create("cv")}
                        >
                          {t("Buat CV", "New CV")}
                        </button>
                        <button
                          type="button"
                          className="outline"
                          disabled={busy}
                          onClick={() => void create("letter")}
                        >
                          {t("Buat surat lamaran", "New cover letter")}
                        </button>
                      </div>
                    </div>
                    {data.documents.map((item) => (
                      <div className="row" key={item.id}>
                        <div>
                          <button
                            type="button"
                            className="title-link"
                            onClick={() => openDraft(item)}
                          >
                            {item.data.title}
                          </button>
                          <p className="muted">
                            {item.id === data.primaryCvId
                              ? `${t("CV Utama", "Primary CV")} · `
                              : ""}
                            {item.data.kind === "cv"
                              ? item.data.template.name
                              : t("Surat lamaran", "Cover letter")}{" "}
                            · {item.data.language.toUpperCase()}
                            {item.data.target ? ` · ${item.data.target}` : ""}
                          </p>
                        </div>
                        <div className="action-row">
                          <button
                            type="button"
                            className="quiet"
                            onClick={() => void create(item.data.kind, item)}
                          >
                            {t("Duplikat", "Duplicate")}
                          </button>
                          <button
                            type="button"
                            className="quiet danger"
                            onClick={() => void remove(item.id)}
                          >
                            {t("Hapus", "Delete")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </section>

                  <section className="rows">
                    <h2>{t("PDF tersimpan", "Saved PDFs")}</h2>
                    {data.exports.length === 0 && (
                      <p className="empty">
                        {t(
                          "Hasil ekspor PDF pribadimu akan muncul di sini.",
                          "Your private PDF exports appear here.",
                        )}
                      </p>
                    )}
                    {data.exports.map((item) => (
                      <div className="row" key={item.id}>
                        <div>
                          <strong>{item.snapshot.title}</strong>
                          <p className="muted">
                            {new Date(item.created_at).toLocaleDateString(lang)}
                          </p>
                        </div>
                        <a
                          className="button outline"
                          href={`/api/exports/${item.id}`}
                        >
                          <DownloadIcon />
                          {t("Unduh PDF", "Download PDF")}
                        </a>
                      </div>
                    ))}
                  </section>
                </div>
              </>
            )}

            {tab === "list" && (
              <div className="content">
                <div className="page-heading">
                  <div>
                    <h1>
                      {t("Draf & PDF Pribadi", "Private Drafts & PDFs")} ·{" "}
                      {data.ownerName}
                    </h1>
                    <p className="muted">
                      {t(
                        "Seluruh draf dan PDF di halaman ini bersifat privat untuk akun owner dan tidak memakai kuota pelanggan.",
                        "All drafts and PDFs here are private to the owner account and do not consume customer export quotas.",
                      )}
                    </p>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void create("cv")}
                    >
                      {t("Buat CV", "New CV")}
                    </button>
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={() => void create("letter")}
                    >
                      {t("Buat surat lamaran", "New cover letter")}
                    </button>
                  </div>
                </div>
                <section className="rows">
                  <h2>{t("Draf", "Drafts")}</h2>
                  {data.documents.length === 0 && (
                    <p className="empty">
                      {t(
                        "Belum ada draf pribadi. Jalankan npm run owner -- --import-cv atau buat draf baru.",
                        "No private drafts yet. Run npm run owner -- --import-cv or create a new draft.",
                      )}
                    </p>
                  )}
                  {data.documents.map((item) => (
                    <div className="row" key={item.id}>
                      <div>
                        <button
                          type="button"
                          className="title-link"
                          onClick={() => openDraft(item)}
                        >
                          {item.data.title}
                        </button>
                        <p className="muted">
                          {item.id === data.primaryCvId
                            ? `${t("CV Utama", "Primary CV")} · `
                            : ""}
                          {item.data.kind === "cv"
                            ? item.data.template.name
                            : t("Surat lamaran", "Cover letter")}{" "}
                          · {item.data.language.toUpperCase()}
                          {item.data.target ? ` · ${item.data.target}` : ""}
                        </p>
                      </div>
                      <div className="action-row">
                        <button
                          type="button"
                          className="quiet"
                          onClick={() => void create(item.data.kind, item)}
                        >
                          {t("Duplikat", "Duplicate")}
                        </button>
                        <button
                          type="button"
                          className="quiet danger"
                          onClick={() => void remove(item.id)}
                        >
                          {t("Hapus", "Delete")}
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
                <section className="rows">
                  <h2>{t("PDF tersimpan", "Saved PDFs")}</h2>
                  {data.exports.length === 0 && (
                    <p className="empty">
                      {t(
                        "Hasil ekspor akan muncul di sini.",
                        "Your PDF exports appear here.",
                      )}
                    </p>
                  )}
                  {data.exports.map((item) => (
                    <div className="row" key={item.id}>
                      <div>
                        <strong>{item.snapshot.title}</strong>
                        <p className="muted">
                          {new Date(item.created_at).toLocaleDateString(lang)}
                        </p>
                      </div>
                      <a
                        className="button outline"
                        href={`/api/exports/${item.id}`}
                      >
                        {t("Unduh PDF", "Download PDF")}
                      </a>
                    </div>
                  ))}
                </section>
              </div>
            )}

            {tab === "bank" && (
              <Bank
                lang={lang}
                value={data.profile}
                apiPath="/api/admin/cv"
                onSaved={async () => {
                  await load();
                }}
              />
            )}
          </main>
        </div>
      )}
    </>
  );
}

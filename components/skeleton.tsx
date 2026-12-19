export function SubpageSkeleton() {
  return (
    <div className="ak-skel-page" role="status" aria-live="polite" aria-label="Memuat halaman">
      <div className="ak-skel-topbar">
        <span className="ak-skel-bar" style={{ width: 112, height: 22 }} />
        <div className="ak-skel-row">
          <span className="ak-skel-bar" style={{ width: 58, height: 14 }} />
          <span className="ak-skel-bar" style={{ width: 58, height: 14 }} />
          <span className="ak-skel-bar" style={{ width: 58, height: 14 }} />
          <span className="ak-skel-bar" style={{ width: 76, height: 30, borderRadius: 8 }} />
        </div>
      </div>
      <div className="ak-skel-hero">
        <div className="ak-skel-inner">
          <span className="ak-skel-bar" style={{ width: 220, height: 26 }} />
          <span className="ak-skel-bar" style={{ width: 340, maxWidth: "85%", height: 14 }} />
        </div>
      </div>
      <div className="ak-skel-inner ak-skel-grid-3">
        {[0, 1, 2].map((idx) => (
          <div className="ak-skel-card" key={idx}>
            <span className="ak-skel-bar" style={{ width: "45%", height: 16 }} />
            <span className="ak-skel-bar" style={{ width: "65%", height: 24 }} />
            <span className="ak-skel-bar" style={{ width: "92%", height: 12 }} />
            <span className="ak-skel-bar" style={{ width: "80%", height: 12 }} />
            <span className="ak-skel-bar" style={{ width: "100%", height: 34, borderRadius: 8, marginTop: 8 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminPanelSkeleton() {
  return (
    <div className="ak-skel-shell" role="status" aria-live="polite" aria-label="Memuat panel admin">
      <aside className="ak-skel-sidebar">
        <span className="ak-skel-bar" style={{ width: 120, height: 22, marginBottom: 14 }} />
        {[0, 1, 2, 3, 4].map((idx) => (
          <span key={idx} className="ak-skel-bar" style={{ width: "100%", height: 32, borderRadius: 7 }} />
        ))}
      </aside>
      <div className="ak-skel-main">
        <div className="ak-skel-row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
          <span className="ak-skel-bar" style={{ width: 190, height: 24 }} />
          <span className="ak-skel-bar" style={{ width: 110, height: 32, borderRadius: 8 }} />
        </div>
        <div className="ak-skel-grid-4">
          {[0, 1, 2, 3].map((idx) => (
            <div className="ak-skel-card" key={idx}>
              <span className="ak-skel-bar" style={{ width: "55%", height: 12 }} />
              <span className="ak-skel-bar" style={{ width: "42%", height: 24 }} />
            </div>
          ))}
        </div>
        <div className="ak-skel-card" style={{ marginTop: 14 }}>
          {[0, 1, 2, 3].map((idx) => (
            <div className="ak-skel-list-row" key={idx}>
              <span className="ak-skel-bar" style={{ width: "45%", height: 14 }} />
              <span className="ak-skel-bar" style={{ width: 78, height: 22, borderRadius: 999 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function WorkspaceSkeleton() {
  return (
    <div className="ak-skel-shell" role="status" aria-live="polite" aria-label="Memuat ruang kerja">
      <aside className="ak-skel-sidebar">
        <span className="ak-skel-bar" style={{ width: 84, height: 11, marginBottom: 6 }} />
        {[0, 1, 2].map((idx) => (
          <span key={idx} className="ak-skel-bar" style={{ width: "100%", height: 30, borderRadius: 7 }} />
        ))}
        <span className="ak-skel-bar" style={{ width: 72, height: 11, marginTop: 10, marginBottom: 4 }} />
        {[0, 1].map((idx) => (
          <span key={idx} className="ak-skel-bar" style={{ width: "100%", height: 30, borderRadius: 7 }} />
        ))}
      </aside>
      <div className="ak-skel-main">
        <div className="ak-skel-row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
          <span className="ak-skel-bar" style={{ width: 170, height: 22 }} />
          <div className="ak-skel-row">
            <span className="ak-skel-bar" style={{ width: 88, height: 32, borderRadius: 8 }} />
            <span className="ak-skel-bar" style={{ width: 120, height: 32, borderRadius: 8 }} />
          </div>
        </div>
        <div className="ak-skel-grid-4">
          {[0, 1, 2, 3].map((idx) => (
            <div className="ak-skel-card" key={idx}>
              <span className="ak-skel-bar" style={{ width: "52%", height: 11 }} />
              <span className="ak-skel-bar" style={{ width: "38%", height: 22 }} />
            </div>
          ))}
        </div>
        <div className="ak-skel-card" style={{ marginTop: 14 }}>
          {[0, 1, 2].map((idx) => (
            <div className="ak-skel-list-row" key={idx}>
              <div style={{ display: "grid", gap: 6, flex: 1 }}>
                <span className="ak-skel-bar" style={{ width: "42%", height: 15 }} />
                <span className="ak-skel-bar" style={{ width: "28%", height: 11 }} />
              </div>
              <span className="ak-skel-bar" style={{ width: 64, height: 28, borderRadius: 7 }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EditorSkeleton() {
  return (
    <div className="ak-skel-editor" role="status" aria-live="polite" aria-label="Memuat editor CV">
      <div className="ak-skel-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.6rem 0.85rem" }}>
        <span className="ak-skel-bar" style={{ width: 180, height: 20 }} />
        <div className="ak-skel-row">
          <span className="ak-skel-bar" style={{ width: 72, height: 30, borderRadius: 7 }} />
          <span className="ak-skel-bar" style={{ width: 102, height: 30, borderRadius: 7 }} />
        </div>
      </div>
      <div className="ak-skel-editor-cols">
        <div className="ak-skel-card" style={{ gap: 10 }}>
          <span className="ak-skel-bar" style={{ width: "100%", height: 34, borderRadius: 8 }} />
          <div className="ak-skel-grid-2">
            <span className="ak-skel-bar" style={{ width: "100%", height: 36, borderRadius: 7 }} />
            <span className="ak-skel-bar" style={{ width: "100%", height: 36, borderRadius: 7 }} />
          </div>
          <span className="ak-skel-bar" style={{ width: "100%", height: 42, borderRadius: 8 }} />
          <span className="ak-skel-bar" style={{ width: "100%", height: 42, borderRadius: 8 }} />
          <span className="ak-skel-bar" style={{ width: "100%", height: 42, borderRadius: 8 }} />
        </div>
        <div className="ak-skel-card ak-skel-paper">
          <span className="ak-skel-bar" style={{ width: "54%", height: 22 }} />
          <span className="ak-skel-bar" style={{ width: "38%", height: 12 }} />
          <span className="ak-skel-bar" style={{ width: "75%", height: 10, marginBottom: 12 }} />
          <span className="ak-skel-bar" style={{ width: "100%", height: 12 }} />
          <span className="ak-skel-bar" style={{ width: "92%", height: 12 }} />
          <span className="ak-skel-bar" style={{ width: "86%", height: 12 }} />
        </div>
      </div>
    </div>
  );
}

export function TabSectionSkeleton() {
  return (
    <div className="ak-skel-tab" role="status" aria-live="polite" aria-label="Memuat bagian">
      <div className="ak-skel-row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
        <span className="ak-skel-bar" style={{ width: 165, height: 20 }} />
        <span className="ak-skel-bar" style={{ width: 96, height: 30, borderRadius: 7 }} />
      </div>
      <div className="ak-skel-card">
        <span className="ak-skel-bar" style={{ width: "60%", height: 14 }} />
        <span className="ak-skel-bar" style={{ width: "100%", height: 36, borderRadius: 7 }} />
        <span className="ak-skel-bar" style={{ width: "85%", height: 12 }} />
        <span className="ak-skel-bar" style={{ width: "92%", height: 36, borderRadius: 7 }} />
      </div>
    </div>
  );
}

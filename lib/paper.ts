import {
  cvFonts,
  entries,
  getCvFont,
  labels,
  resolveDocumentFontId,
  resolveDocumentFontSize,
  tr,
  type CvDensity,
  type DocumentData,
  type FontAvailability,
  type Item,
} from "./model";

const interFontFaces = [400, 500, 600, 700]
  .map(
    (weight) =>
      `@font-face{font-family:"Inter";font-style:normal;font-weight:${weight};font-display:swap;src:url("/fonts/inter-latin-${weight}-normal.woff") format("woff");}`,
  )
  .join("");

const fallbackFontFaces = Array.from(
  new Map(
    cvFonts
      .filter((f) => f.fallbackSlug !== "inter")
      .map((f) => [f.fallbackSlug, f]),
  ).values(),
)
  .flatMap((f) =>
    [400, 700].map(
      (weight) =>
        `@font-face{font-family:"${f.fallbackName}";font-style:normal;font-weight:${weight};font-display:swap;src:url("/fonts/${f.fallbackSlug}-latin-${weight}-normal.woff2") format("woff2");}`,
    ),
  )
  .join("");

export const paperCss = `
${interFontFaces}
${fallbackFontFaces}
@page{size:A4 portrait;margin:11mm 13mm 13mm 13mm}
.paper-doc{
  --ink-primary:#111827;
  --ink-body:#1f2937;
  --ink-secondary:#374151;
  --ink-muted:#52525b;
  --rule-strong:#18181b;
  --rule-subtle:#d4d4d8;
  --link-underline:#9ca3af;
  --fs-name:20.5pt;
  --fs-role:11pt;
  --fs-section:9.8pt;
  --fs-entry:9.5pt;
  --fs-body:9.1pt;
  --fs-meta:8.5pt;
  --lh-body:1.38;
  --space-section-top:9.5pt;
  --space-section-gap:4.5pt;
  --space-entry-gap:5.5pt;
  --space-bullet-top:2pt;
  --space-bullet-gap:1.8pt;
  --space-compact-gap:2.8pt;
  font-family:"Inter",Arial,sans-serif;
  font-size:var(--fs-body);
  line-height:var(--lh-body);
  color:var(--ink-body);
  background:#ffffff;
  overflow-wrap:anywhere;
  -webkit-font-smoothing:antialiased;
  font-feature-settings:'cv02','cv03','cv04','cv11';
}
.paper-doc.density-airy{
  --fs-body:9.3pt;
  --lh-body:1.44;
  --space-section-top:11.5pt;
  --space-section-gap:5.5pt;
  --space-entry-gap:7pt;
  --space-bullet-top:2.5pt;
  --space-bullet-gap:2.2pt;
  --space-compact-gap:3.4pt;
}
.paper-doc.density-tight{
  --fs-body:8.95pt;
  --lh-body:1.34;
  --space-section-top:8pt;
  --space-section-gap:3.8pt;
  --space-entry-gap:4.6pt;
  --space-bullet-top:1.6pt;
  --space-bullet-gap:1.4pt;
  --space-compact-gap:2.3pt;
}
.paper-doc *{box-sizing:border-box}
.paper-doc a{color:inherit;text-decoration:none}
.paper-doc .paper-link,.paper-doc .entry-right a,.paper-doc .compact-left a,.paper-doc .compact-right a,.paper-doc .skill-value a,.paper-doc .cv-contact-row a.link-u,.paper-doc .entry-note a{
  color:inherit;
  text-decoration:underline;
  text-decoration-color:var(--link-underline);
  text-decoration-thickness:0.7pt;
  text-underline-offset:2pt;
}
.paper-doc strong,.paper-doc b{font-weight:600;color:var(--ink-primary)}
.paper-doc em{font-style:italic}

/* ===================== CV HEADER ===================== */
.paper-doc .cv-header{
  display:flex;
  align-items:center;
  gap:12pt;
  padding-bottom:8.5pt;
  border-bottom:1.25pt solid var(--rule-strong);
  margin-bottom:1pt;
  break-inside:avoid;
}
.paper-doc .cv-header.no-photo{display:block}
.paper-doc .cv-photo-wrap{
  flex:0 0 auto;
  width:22mm;
  height:27.5mm;
  border-radius:2.5pt;
  overflow:hidden;
  border:0.75pt solid var(--rule-subtle);
}
.paper-doc .cv-photo{
  width:100%;
  height:100%;
  object-fit:cover;
  object-position:center 15%;
  display:block;
}
.paper-doc .cv-header-main{
  flex:1 1 auto;
  min-width:0;
  display:flex;
  flex-direction:column;
  justify-content:center;
}
.paper-doc .cv-name{
  font-size:var(--fs-name);
  font-weight:700;
  color:var(--ink-primary);
  letter-spacing:-0.02em;
  line-height:1.08;
  text-transform:uppercase;
  margin:0;
}
.paper-doc .cv-role{
  font-size:var(--fs-role);
  font-weight:600;
  color:var(--ink-secondary);
  letter-spacing:0.035em;
  line-height:1.25;
  text-transform:uppercase;
  margin:3.5pt 0 0;
}
.paper-doc .cv-header-rule{
  height:0.75pt;
  background:var(--rule-subtle);
  margin:5.5pt 0;
}
.paper-doc .cv-contacts{
  display:flex;
  flex-direction:column;
  gap:2pt;
  font-size:var(--fs-meta);
  line-height:1.35;
  color:var(--ink-secondary);
}
.paper-doc .cv-contact-row{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:0 5.5pt;
}
.paper-doc .cv-contact-row .sep{color:#a1a1aa;font-weight:400}

/* ===================== SECTIONS ===================== */
.paper-doc .cv-section{margin-top:var(--space-section-top)}
.paper-doc .cv-section-title{
  font-size:var(--fs-section);
  font-weight:700;
  color:var(--ink-primary);
  letter-spacing:0.055em;
  text-transform:uppercase;
  line-height:1.2;
  margin:0 0 var(--space-section-gap);
  padding-bottom:3pt;
  border-bottom:0.9pt solid var(--rule-strong);
  break-after:avoid;
  page-break-after:avoid;
}
.paper-doc .summary-text{
  font-size:var(--fs-body);
  line-height:var(--lh-body);
  color:var(--ink-body);
  text-align:justify;
  margin:0;
  white-space:pre-wrap;
}

/* ===================== STANDARD ENTRIES ===================== */
.paper-doc .entry-list{
  display:flex;
  flex-direction:column;
  gap:var(--space-entry-gap);
}
.paper-doc .entry{
  break-inside:avoid;
  page-break-inside:avoid;
}
.paper-doc .entry-header{
  display:flex;
  justify-content:space-between;
  align-items:baseline;
  gap:10pt;
  line-height:1.32;
  break-after:avoid;
  page-break-after:avoid;
}
.paper-doc .entry-left{
  font-size:var(--fs-entry);
  color:var(--ink-primary);
  min-width:0;
}
.paper-doc .entry-role{font-weight:700;color:var(--ink-primary)}
.paper-doc .entry-sep{color:#9ca3af;font-weight:400;margin:0 3.5pt}
.paper-doc .entry-org{font-weight:500;color:var(--ink-secondary)}
.paper-doc .detail,.paper-doc .entry-right{
  flex:0 0 auto;
  font-size:var(--fs-meta);
  font-weight:400;
  color:var(--ink-muted);
  white-space:nowrap;
  text-align:right;
  break-after:avoid;
  page-break-after:avoid;
}
.paper-doc .entry-right .meta-sep,.paper-doc .compact-right .meta-sep{
  color:#a1a1aa;
  margin:0 3.5pt;
}
.paper-doc .entry-right a,.paper-doc .compact-right a{
  color:var(--ink-secondary);
  font-weight:500;
}
.paper-doc .entry-bullets{
  list-style-type:disc;
  list-style-position:outside;
  margin:var(--space-bullet-top) 0 0;
  padding-left:11.5pt;
  display:flex;
  flex-direction:column;
  gap:var(--space-bullet-gap);
}
.paper-doc .entry-bullets li{
  font-size:var(--fs-body);
  line-height:var(--lh-body);
  color:var(--ink-body);
  padding-left:1.5pt;
}
.paper-doc .entry-bullets li::marker{color:var(--ink-muted);font-size:7pt}
.paper-doc .entry-note{
  font-size:var(--fs-body);
  line-height:var(--lh-body);
  color:var(--ink-body);
  margin:2pt 0 0;
  white-space:pre-wrap;
}

/* ===================== COMPACT LISTS ===================== */
.paper-doc .compact-list{
  display:flex;
  flex-direction:column;
  gap:var(--space-compact-gap);
}
.paper-doc .compact-row{
  display:flex;
  justify-content:space-between;
  align-items:baseline;
  gap:10pt;
  line-height:1.38;
  break-inside:avoid;
  page-break-inside:avoid;
}
.paper-doc .compact-left{
  font-size:var(--fs-body);
  color:var(--ink-body);
  min-width:0;
}
.paper-doc .compact-left .primary{font-weight:600;color:var(--ink-primary)}
.paper-doc .compact-left .secondary{color:var(--ink-secondary)}
.paper-doc .compact-right{
  flex:0 0 auto;
  font-size:var(--fs-meta);
  color:var(--ink-muted);
  white-space:nowrap;
  text-align:right;
}

/* ===================== SKILLS GRID ===================== */
.paper-doc .skills-grid{
  display:grid;
  grid-template-columns:106pt 1fr;
  column-gap:8pt;
  row-gap:var(--space-compact-gap);
  align-items:baseline;
}
.paper-doc .skill-label{
  font-size:var(--fs-body);
  font-weight:600;
  color:var(--ink-primary);
  line-height:1.38;
}
.paper-doc .skill-value{
  font-size:var(--fs-body);
  color:var(--ink-body);
  line-height:1.38;
}
.paper-doc .skill-span{grid-column:1 / -1}

/* ===================== TEMPLATE ACCENTS ===================== */
.paper-doc.starter .cv-header{border-bottom-color:var(--paper-accent)}
.paper-doc.starter .cv-section-title{color:var(--paper-accent);border-bottom-color:var(--paper-accent)}
.paper-doc.modern .cv-header{padding:2pt 0 8.5pt 10pt;border-left:3pt solid var(--paper-accent);border-bottom-color:var(--rule-subtle)}
.paper-doc.modern .cv-section-title{color:var(--paper-accent);border-bottom-color:var(--rule-subtle)}

/* ===================== PREVIEW FOOTER HINT ===================== */
.paper-doc .cv-preview-footer{
  margin-top:16pt;
  padding-top:4pt;
  border-top:0.75pt solid var(--rule-subtle);
  display:flex;
  justify-content:space-between;
  align-items:center;
  font-size:7.5pt;
  font-weight:500;
  letter-spacing:0.06em;
  color:#71717a;
}

/* ===================== COVER LETTER (SURAT LAMARAN) ===================== */
.paper-doc.is-letter{
  font-size:9.25pt;
  line-height:1.42;
}
.paper-doc .letter-header{
  padding-bottom:7pt;
  border-bottom:1.4pt solid var(--rule-strong);
  margin-bottom:10pt;
  break-inside:avoid;
}
.paper-doc .letter-name{
  font-size:15.5pt;
  font-weight:700;
  color:var(--ink-primary);
  letter-spacing:-0.015em;
  text-transform:uppercase;
  line-height:1.15;
  margin:0;
}
.paper-doc .letter-subtitle{
  font-size:9.2pt;
  font-weight:600;
  color:var(--ink-secondary);
  letter-spacing:0.03em;
  text-transform:uppercase;
  margin-top:2pt;
}
.paper-doc .letter-contact{
  margin-top:4pt;
  font-size:8.4pt;
  color:var(--ink-muted);
  display:flex;
  flex-wrap:wrap;
  gap:0 6pt;
}
.paper-doc .letter-contact .sep{color:#a1a1aa}
.paper-doc .letter-top-meta{
  display:flex;
  justify-content:space-between;
  align-items:flex-start;
  gap:14pt;
  margin-bottom:10pt;
}
.paper-doc .letter-meta-table{border-collapse:collapse}
.paper-doc .letter-meta-table td{padding:0.8pt 0;vertical-align:top}
.paper-doc .letter-meta-table td.lbl{width:58pt;color:var(--ink-secondary);font-weight:500}
.paper-doc .letter-meta-table td.col{width:10pt}
.paper-doc .letter-date{white-space:nowrap;color:var(--ink-body)}
.paper-doc .letter-recipient{margin-bottom:9pt;line-height:1.4}
.paper-doc .letter-salutation{margin:0 0 6pt}
.paper-doc .letter-para{margin:0 0 6.5pt;text-align:justify;white-space:pre-wrap}
.paper-doc .letter-biodata{margin:5pt 0 7pt 10pt;border-collapse:collapse}
.paper-doc .letter-biodata td{padding:1.2pt 0;vertical-align:top}
.paper-doc .letter-biodata td.lbl{width:118pt;color:var(--ink-secondary);font-weight:500}
.paper-doc .letter-biodata td.col{width:10pt}
.paper-doc .letter-biodata td.val{color:var(--ink-primary)}
.paper-doc .letter-list{margin:3pt 0 7pt 16pt;padding-left:8pt}
.paper-doc .letter-list li{margin-bottom:2.5pt;text-align:justify}
.paper-doc .letter-attachments-title{margin:0 0 3pt}
.paper-doc .letter-attachments{margin:0 0 7pt 16pt;padding-left:8pt}
.paper-doc .letter-attachments li{margin-bottom:1.5pt}
.paper-doc .letter-signature{
  margin-top:11pt;
  width:185pt;
  margin-left:auto;
  text-align:left;
  break-inside:avoid;
}
.paper-doc .letter-sig-space{height:36pt}
.paper-doc .letter-sig-name{
  font-weight:700;
  color:var(--ink-primary);
  border-bottom:0.75pt solid var(--ink-primary);
  display:inline-block;
  padding-bottom:1pt;
}
.paper-doc [data-blank]{color:#52525b}
`;

export function paperPageFooterCss(data: DocumentData): string {
  if (data.kind === "letter") {
    return `@page{size:A4 portrait;margin:13mm 17mm 13mm 17mm;}`;
  }
  const cleanName = (data.profile.name || "")
    .trim()
    .toUpperCase()
    .replace(/["\\\r\n]/g, "");
  return `@page{
    size:A4 portrait;
    margin:11mm 13mm 13mm 13mm;
    @bottom-left{
      content:"${cleanName}";
      font-family:"Inter",Arial,sans-serif;
      font-size:7.5pt;
      font-weight:500;
      letter-spacing:0.06em;
      color:#71717a;
      border-top:0.75pt solid #d4d4d8;
      padding-top:3.5pt;
      vertical-align:top;
      margin-bottom:5mm;
    }
    @bottom-center{
      content:" ";
      border-top:0.75pt solid #d4d4d8;
      margin-bottom:5mm;
    }
    @bottom-right{
      content:counter(page) " / " counter(pages);
      font-family:"Inter",Arial,sans-serif;
      font-size:7.5pt;
      font-weight:500;
      color:#71717a;
      border-top:0.75pt solid #d4d4d8;
      padding-top:3.5pt;
      vertical-align:top;
      margin-bottom:5mm;
    }
  }`;
}

export function resolveFontStack(
  data: Pick<DocumentData, "font" | "template">,
  availability?: FontAvailability,
) {
  const id = resolveDocumentFontId(data);
  const entry = getCvFont(id);
  const available = availability?.[id] ?? true;
  const cssStack =
    entry.bundled || available
      ? `${entry.primaryCss},"${entry.fallbackName}",${entry.generic}`
      : `"${entry.fallbackName}",${entry.generic}`;
  return {
    id,
    entry,
    available: entry.bundled ? true : available,
    activeFontName: entry.bundled || available ? entry.label : entry.fallbackName,
    cssStack,
  };
}

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );

function richInline(value: string): string {
  const escaped = escape(value);
  return escaped
    .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
}

function parseSafeHttpUrl(raw: string): URL | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed;
    }
  } catch {
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed)) {
      try {
        return new URL(`https://${trimmed}`);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function cleanDisplayUrl(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(?:www\.)?/i, "")
    .replace(/\/+$/, "");
}

function renderAnchor(
  urlRaw: string,
  labelRaw?: string,
  preview?: boolean,
  cls = "",
): string {
  const parsed = parseSafeHttpUrl(urlRaw);
  const cleanUrl = cleanDisplayUrl(urlRaw);
  const label = (labelRaw ?? "").trim();
  const displayText = label
    ? label.toLowerCase() === cleanUrl.toLowerCase() ||
      cleanUrl.toLowerCase().includes(label.toLowerCase())
      ? label.includes(".") || label.includes("/")
        ? label
        : cleanUrl
      : `${label}: ${cleanUrl}`
    : cleanUrl;

  if (parsed) {
    if (preview) {
      return `<span class="paper-link${cls ? ` ${cls}` : ""}">${escape(displayText)}</span>`;
    }
    return `<a href="${escape(parsed.href)}"${cls ? ` class="${cls}"` : ""}>${escape(displayText)}</a>`;
  }
  if (!urlRaw && label) return `<span>${escape(label)}</span>`;
  if (label && urlRaw && label !== urlRaw) {
    return `<span>${escape(label)}: ${escape(urlRaw)}</span>`;
  }
  return `<span>${escape(urlRaw || label)}</span>`;
}

function renderActionLink(
  urlRaw: string,
  labelRaw?: string,
  preview?: boolean,
): string {
  const parsed = parseSafeHttpUrl(urlRaw);
  const text = (labelRaw ?? "").trim() || cleanDisplayUrl(urlRaw);
  if (!text) return "";
  if (parsed) {
    return preview
      ? `<span class="paper-link">${escape(text)}</span>`
      : `<a href="${escape(parsed.href)}">${escape(text)}</a>`;
  }
  return `<span>${escape(text)}</span>`;
}

function buildContactRows(
  data: DocumentData,
  preview?: boolean,
): string[][] {
  const { profile } = data;
  const row1: string[] = [];
  if (profile.phone?.trim()) row1.push(`<span>${escape(profile.phone.trim())}</span>`);
  if (profile.email?.trim()) {
    const em = profile.email.trim();
    row1.push(
      preview
        ? `<span>${escape(em)}</span>`
        : `<a href="mailto:${escape(em)}">${escape(em)}</a>`,
    );
  }
  if (profile.location?.trim()) {
    row1.push(`<span>${escape(profile.location.trim())}</span>`);
  }

  const visibleLinks = (profile.items.links ?? []).filter(
    (x) => x.visible && (x.title.trim() || x.body.trim() || x.linkUrl?.trim()),
  );
  const textBadges: string[] = [];
  const urlLinks: string[] = [];

  for (const item of visibleLinks) {
    const rawUrl = (item.linkUrl || item.body || "").trim();
    const parsed = parseSafeHttpUrl(rawUrl);
    if (parsed) {
      urlLinks.push(renderAnchor(rawUrl, item.title || item.linkLabel, preview, "link-u"));
    } else {
      const text =
        item.title && item.body && item.title !== item.body
          ? `${item.title}: ${item.body}`
          : item.title || item.body;
      if (text.trim()) textBadges.push(`<span>${escape(text.trim())}</span>`);
    }
  }

  row1.push(...textBadges);

  if (urlLinks.length === 0) {
    return row1.length ? [row1] : [];
  }
  if (row1.length + urlLinks.length <= 4) {
    return [[...row1, ...urlLinks]];
  }
  const rows: string[][] = [];
  if (row1.length) rows.push(row1);
  rows.push(urlLinks);
  return rows;
}

function renderEntryItem(item: Item, preview?: boolean): string {
  const titleHtml = item.title.trim()
    ? `<span class="entry-role">${richInline(item.title.trim())}</span>`
    : "";
  const orgText = (item.organization ?? "").trim();
  const orgHtml = orgText
    ? `${titleHtml ? `<span class="entry-sep">|</span>` : ""}<span class="entry-org">${richInline(orgText)}</span>`
    : "";

  const rightParts: string[] = [];
  if (item.detail.trim()) {
    const detailUrl = parseSafeHttpUrl(item.detail.trim());
    if (detailUrl) {
      rightParts.push(renderActionLink(item.detail.trim(), item.linkLabel, preview));
    } else {
      rightParts.push(`<span>${richInline(item.detail.trim())}</span>`);
    }
  }
  const extraUrl = (item.linkUrl ?? "").trim();
  if (extraUrl) {
    rightParts.push(renderActionLink(extraUrl, item.linkLabel, preview));
  }
  const rightHtml = rightParts.length
    ? `<div class="entry-right detail">${rightParts.join('<span class="meta-sep">&middot;</span>')}</div>`
    : "";

  const bulletLines = item.body
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-•]\s*|\*\s+)/, "").trim())
    .filter(Boolean);

  const bulletsHtml = bulletLines.length
    ? `<ul class="entry-bullets">${bulletLines
        .map((line) => `<li>${richInline(line)}</li>`)
        .join("")}</ul>`
    : "";

  return `<div class="entry"><div class="entry-header"><div class="entry-left">${titleHtml}${orgHtml}</div>${rightHtml}</div>${bulletsHtml}</div>`;
}

function renderPublicationItem(item: Item, preview?: boolean): string {
  const roleHtml = item.title.trim()
    ? `<span class="entry-role">${richInline(item.title.trim())}</span>`
    : "";
  const journalText = (item.organization ?? "").trim();
  const journalHtml = journalText
    ? `${roleHtml ? `<span class="entry-sep">|</span>` : ""}<span class="entry-org">${richInline(journalText)}</span>`
    : "";

  const rightParts: string[] = [];
  if (item.detail.trim()) rightParts.push(`<span>${escape(item.detail.trim())}</span>`);
  const extraUrl = (item.linkUrl ?? "").trim();
  if (extraUrl) {
    rightParts.push(renderActionLink(extraUrl, item.linkLabel || "DOI", preview));
  }
  const rightHtml = rightParts.length
    ? `<div class="entry-right detail">${rightParts.join('<span class="meta-sep">&middot;</span>')}</div>`
    : "";

  const noteHtml = item.body.trim()
    ? `<p class="entry-note">${richInline(item.body.trim())}</p>`
    : "";

  return `<div class="entry"><div class="entry-header"><div class="entry-left">${roleHtml}${journalHtml}</div>${rightHtml}</div>${noteHtml}</div>`;
}

function renderCompactItem(item: Item, preview?: boolean): string {
  const primary = item.title.trim();
  const secondary = (item.organization || item.body || "").trim();
  const leftParts: string[] = [];
  if (primary) leftParts.push(`<span class="primary">${richInline(primary)}</span>`);
  if (secondary) {
    leftParts.push(
      `${primary ? `<span class="entry-sep">|</span>` : ""}<span class="secondary">${richInline(secondary)}</span>`,
    );
  }
  const rightParts: string[] = [];
  if (item.detail.trim()) rightParts.push(`<span>${escape(item.detail.trim())}</span>`);
  const extraUrl = (item.linkUrl ?? "").trim();
  if (extraUrl) {
    rightParts.push(renderActionLink(extraUrl, item.linkLabel, preview));
  }
  const rightHtml = rightParts.length
    ? `<div class="compact-right detail">${rightParts.join('<span class="meta-sep">&middot;</span>')}</div>`
    : "";

  return `<div class="compact-row entry"><div class="compact-left">${leftParts.join("")}</div>${rightHtml}</div>`;
}

function renderSkillsSection(items: Item[]): string {
  const rows = items
    .map((item) => {
      const cat = item.title.trim();
      const val = (item.body || item.organization || item.detail || "").trim();
      if (cat && val) {
        return `<div class="skill-label">${richInline(cat)}</div><div class="skill-value">${richInline(val)}</div>`;
      }
      const single = cat || val;
      return single
        ? `<div class="skill-value skill-span">${richInline(single)}</div>`
        : "";
    })
    .filter(Boolean)
    .join("");
  return `<div class="skills-grid">${rows}</div>`;
}

function renderCoverLetter(
  data: DocumentData,
  fontInfo: ReturnType<typeof resolveFontStack>,
  fontStyle: string,
  options?: { preview?: boolean },
): string {
  const { profile, letter, language } = data;
  const nameText = escape(profile.name || tr(language, "Nama Lengkap", "Full Name"));
  const roleText = (profile.headline || data.target || "").trim();
  const contactRows = buildContactRows(data, options?.preview);
  const flatContacts = contactRows.flat();

  const headerHtml = `<header class="letter-header">
    ${options?.preview ? `<p class="letter-name">${nameText}</p>` : `<h1 class="letter-name">${nameText}</h1>`}
    ${roleText ? `<div class="letter-subtitle">${escape(roleText)}</div>` : ""}
    ${flatContacts.length ? `<div class="letter-contact">${flatContacts.join('<span class="sep">|</span>')}</div>` : ""}
  </header>`;

  const subject = (letter.subject ?? "").trim();
  const attachmentCount = (letter.attachmentCount ?? "").trim();
  const cityDate = (letter.cityDate ?? "").trim();
  const metaRows: string[] = [];
  if (subject) {
    metaRows.push(
      `<tr><td class="lbl">${tr(language, "Perihal", "Subject")}</td><td class="col">:</td><td><strong>${escape(subject)}</strong></td></tr>`,
    );
  }
  if (attachmentCount) {
    metaRows.push(
      `<tr><td class="lbl">${tr(language, "Lampiran", "Enclosure")}</td><td class="col">:</td><td>${escape(attachmentCount)}</td></tr>`,
    );
  }
  const topMetaHtml =
    metaRows.length || cityDate
      ? `<div class="letter-top-meta">
          ${metaRows.length ? `<table class="letter-meta-table">${metaRows.join("")}</table>` : "<div></div>"}
          ${cityDate ? `<div class="letter-date">${escape(cityDate)}</div>` : ""}
        </div>`
      : "";

  const recipientLines = [
    ...(letter.recipient || "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
    ...(letter.company || "")
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
  ];
  const recipientHtml = recipientLines.length
    ? `<div class="letter-recipient">${recipientLines
        .map((ln, idx) =>
          idx === 1 && recipientLines.length >= 2
            ? `<div><strong>${richInline(ln)}</strong></div>`
            : `<div>${richInline(ln)}</div>`,
        )
        .join("")}</div>`
    : "";

  const openingTrim = (letter.opening || "").trim();
  const hasSalutationInOpening = /^(dengan hormat|dear\b|yth\.)/i.test(openingTrim);
  const salutationHtml =
    !hasSalutationInOpening && (openingTrim || letter.body.trim())
      ? `<p class="letter-salutation">${tr(language, "Dengan hormat,", "Dear Hiring Team,")}</p>`
      : "";

  const openingHtml = openingTrim
    ? `<p class="letter-para">${richInline(openingTrim)}</p>`
    : "";

  const biodataLines = (letter.biodata ?? "")
    .split(/\r?\n/)
    .map((ln) => ln.trim())
    .filter(Boolean)
    .map((ln) => {
      const sep = ln.indexOf(":");
      if (sep > 0) {
        return [ln.slice(0, sep).trim(), ln.slice(sep + 1).trim()] as const;
      }
      return ["", ln] as const;
    });
  const biodataHtml = biodataLines.length
    ? `<table class="letter-biodata">${biodataLines
        .map(([k, v]) =>
          k
            ? `<tr><td class="lbl">${escape(k)}</td><td class="col">:</td><td class="val">${richInline(v)}</td></tr>`
            : `<tr><td class="val" colspan="3">${richInline(v)}</td></tr>`,
        )
        .join("")}</table>`
    : "";

  const bodyParagraphs = (letter.body || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const bodyHtml = bodyParagraphs
    .map((p) => `<p class="letter-para">${richInline(p)}</p>`)
    .join("");

  const highlightLines = (letter.highlights ?? "")
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*(?:[-•]\s*|\*\s+)/, "").trim())
    .filter(Boolean);
  const highlightsHtml = highlightLines.length
    ? `<ul class="letter-list">${highlightLines
        .map((h) => `<li>${richInline(h)}</li>`)
        .join("")}</ul>`
    : "";

  const attachmentLines = (letter.attachments ?? "")
    .split(/\r?\n/)
    .map((s) => s.replace(/^\s*(?:[-•]\s*|\*\s+|\d+[.)]\s*)/, "").trim())
    .filter(Boolean);
  const attachmentsHtml = attachmentLines.length
    ? `<p class="letter-attachments-title">${tr(
        language,
        "Sebagai bahan pertimbangan Bapak/Ibu, bersama surat lamaran ini saya lampirkan dokumen pendukung berikut:",
        "For your consideration, I have enclosed the following supporting documents:",
      )}</p><ol class="letter-attachments">${attachmentLines
        .map((a) => `<li>${richInline(a)}</li>`)
        .join("")}</ol>`
    : "";

  const closingTrim = (letter.closing || "").trim();
  const closingHtml = closingTrim
    ? `<p class="letter-para">${richInline(closingTrim)}</p>`
    : "";

  const sigName = (letter.signature || profile.name || "").trim();
  const signatureHtml = sigName
    ? `<div class="letter-signature">
        <div>${tr(language, "Hormat saya,", "Sincerely,")}</div>
        <div class="letter-sig-space"></div>
        <div class="letter-sig-name">${escape(sigName)}</div>
      </div>`
    : "";

  return `<article class="paper-doc is-letter ${escape(data.template.slug)}" data-font="${escape(fontInfo.id)}" data-active-font="${escape(fontInfo.activeFontName)}" lang="${escape(language)}" style="${fontStyle}">${headerHtml}${topMetaHtml}${recipientHtml}${salutationHtml}${openingHtml}${biodataHtml}${bodyHtml}${highlightsHtml}${attachmentsHtml}${closingHtml}${signatureHtml}</article>`;
}

const COMPACT_SECTIONS = new Set<string>(["ambassador", "awards", "certificates"]);
const SKILLS_SECTIONS = new Set<string>(["skills", "languages"]);

export function renderPaper(
  data: DocumentData,
  availability?: FontAvailability,
  options?: { preview?: boolean },
) {
  const { profile, language, template } = data;
  const fontInfo = resolveFontStack(data, availability);
  const size = resolveDocumentFontSize(data);
  const density: CvDensity = data.density ?? "normal";
  const densityCls =
    density === "airy"
      ? "density-airy"
      : density === "tight"
        ? "density-tight"
        : "";
  const fontStyle = `font-family:${escape(fontInfo.cssStack)};${
    size ? `--fs-body:${Number(size)}pt;font-size:${Number(size)}pt;` : ""
  }`;

  if (data.kind === "letter") {
    return renderCoverLetter(data, fontInfo, fontStyle, options);
  }

  const nameText = escape(
    profile.name || tr(language, "Nama Lengkap", "Full Name"),
  );
  const roleText = (profile.headline || data.target || "").trim();
  const contactRows = buildContactRows(data, options?.preview);
  const safePhotoSrc =
    profile.showPhoto &&
    profile.photo &&
    /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(profile.photo)
      ? profile.photo
      : "";

  const photoHtml = safePhotoSrc
    ? `<div class="cv-photo-wrap"><img class="cv-photo" src="${safePhotoSrc}" alt="${nameText}" /></div>`
    : "";

  const nameHeading = options?.preview
    ? `<p class="paper-name cv-name">${nameText}</p>`
    : `<h1 class="cv-name">${nameText}</h1>`;

  const contactsHtml = contactRows.length
    ? `<div class="cv-header-rule"></div><div class="cv-contacts">${contactRows
        .map(
          (row) =>
            `<div class="cv-contact-row">${row.join('<span class="sep">|</span>')}</div>`,
        )
        .join("")}</div>`
    : "";

  const header = `<header class="${safePhotoSrc ? "cv-header" : "cv-header no-photo"}">${photoHtml}<div class="cv-header-main">${nameHeading}${roleText ? `<div class="cv-role">${escape(roleText)}</div>` : ""}${contactsHtml}</div></header>`;

  const starterOrder = [
    "summary",
    "education",
    "projects",
    "skills",
    "experience",
  ] as const;
  const isDefaultOrder =
    profile.order.length === entries.length &&
    profile.order.every((k, i) => k === entries[i]);
  const base = isDefaultOrder
    ? template.settings.order ??
      (template.slug === "starter" ? starterOrder : [])
    : profile.order;
  const order = [...new Set([...base, ...entries])];

  const body = order
    .filter((key) => key !== "links")
    .map((key) => {
      const items = (profile.items[key] ?? []).filter(
        (x) =>
          x.visible &&
          (x.title.trim() ||
            (x.organization ?? "").trim() ||
            x.detail.trim() ||
            x.body.trim() ||
            (x.linkUrl ?? "").trim()),
      );
      if (!items.length) return "";
      let contents = "";
      if (key === "summary") {
        contents = items
          .map((x) => {
            const text = (x.body || x.title).trim();
            return text ? `<p class="summary-text">${richInline(text)}</p>` : "";
          })
          .filter(Boolean)
          .join("");
      } else if (SKILLS_SECTIONS.has(key)) {
        contents = renderSkillsSection(items);
      } else if (COMPACT_SECTIONS.has(key)) {
        contents = `<div class="compact-list">${items
          .map((x) => renderCompactItem(x, options?.preview))
          .join("")}</div>`;
      } else if (key === "publications") {
        contents = `<div class="entry-list">${items
          .map((x) => renderPublicationItem(x, options?.preview))
          .join("")}</div>`;
      } else {
        contents = `<div class="entry-list">${items
          .map((x) => renderEntryItem(x, options?.preview))
          .join("")}</div>`;
      }
      const sectionLabel = labels[key][language === "id" ? 0 : 1];
      return `<section class="cv-section"><h2 class="cv-section-title">${escape(sectionLabel)}</h2>${contents}</section>`;
    })
    .filter(Boolean)
    .join("");

  const previewFooter =
    options?.preview && profile.name.trim()
      ? `<div class="cv-preview-footer" aria-hidden="true"><span>${escape(profile.name.trim().toUpperCase())}</span><span>1 / 1</span></div>`
      : "";

  const accent = /^#[0-9a-f]{6}$/i.test(template.settings.accent ?? "")
    ? template.settings.accent
    : "#0e6b4a";

  return `<article class="paper-doc ${escape(template.slug)}${densityCls ? ` ${densityCls}` : ""}" data-font="${escape(fontInfo.id)}" data-active-font="${escape(fontInfo.activeFontName)}" data-density="${escape(density)}" lang="${escape(language)}" style="--paper-accent:${accent};${fontStyle}">${header}${body}${previewFooter}</article>`;
}

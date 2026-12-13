import {
  cvFonts,
  entries,
  getCvFont,
  labels,
  resolveDocumentFontId,
  resolveDocumentFontSize,
  tr,
  type DocumentData,
  type FontAvailability,
} from "./model";

const fallbackFontFaces = Array.from(
  new Map(cvFonts.map((f) => [f.fallbackSlug, f])).values(),
)
  .flatMap((f) =>
    [400, 700].map(
      (weight) =>
        `@font-face{font-family:"${f.fallbackName}";font-style:normal;font-weight:${weight};font-display:swap;src:url("/fonts/${f.fallbackSlug}-latin-${weight}-normal.woff2") format("woff2");}`,
    ),
  )
  .join("");

export const paperCss = `
${fallbackFontFaces}
@page{size:A4;margin:15mm 15mm 15mm} .paper-doc{font-family:Arial,"Arimo",sans-serif;color:#16221c;font-size:10.5pt;line-height:1.4;overflow-wrap:anywhere}
.paper-doc h1,.paper-doc .paper-name{font-size:23pt;line-height:1.05;letter-spacing:-.5pt;margin:0 0 4pt;color:#0d2118;font-weight:700}
.paper-doc header{margin-bottom:14pt;break-inside:avoid}.paper-doc header p{margin:2pt 0}
.paper-doc h2{font-size:11pt;line-height:1.25;margin:11pt 0 4pt;break-after:avoid;page-break-after:avoid}
.paper-doc h3{font-size:1em;margin:0;break-after:avoid;page-break-after:avoid}.paper-doc p{margin:2pt 0;white-space:pre-wrap;orphans:2;widows:2}
.paper-doc .entry{margin-bottom:6pt;break-inside:avoid;page-break-inside:avoid}.paper-doc .detail{color:#41564b;break-after:avoid;page-break-after:avoid}.paper-doc a,.paper-doc .paper-link{color:inherit;text-decoration:underline}
.paper-doc.classic header{text-align:center;border-bottom:1px solid #24382e;padding-bottom:7pt}
.paper-doc.classic h2{border-bottom:1px solid #9eb0a6;padding-bottom:2pt;color:#16221c}
.paper-doc.starter header{padding-bottom:7pt;border-bottom:2px solid var(--paper-accent)}
.paper-doc.modern h2,.paper-doc.starter h2{color:var(--paper-accent)}
.paper-doc.modern header{padding:3pt 0 3pt 10pt;border-left:3px solid var(--paper-accent)}
.paper-doc.modern h2{border-top:1px solid #c5dad0;padding-top:4pt}
.paper-doc .letter-block{margin:0 0 12pt}.paper-doc [data-blank]{color:#41564b}
`;

export function resolveFontStack(
  data: Pick<DocumentData, "font" | "template">,
  availability?: FontAvailability,
) {
  const id = resolveDocumentFontId(data);
  const entry = getCvFont(id);
  const available = availability?.[id] ?? true;
  const cssStack = available
    ? `${entry.primaryCss},"${entry.fallbackName}",${entry.generic}`
    : `"${entry.fallbackName}",${entry.generic}`;
  return {
    id,
    entry,
    available,
    activeFontName: available ? entry.label : entry.fallbackName,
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
function paragraph(value: string, cls = "") {
  return value ? `<p class="${cls}">${escape(value)}</p>` : "";
}
function link(value: string, label?: string, preview?: boolean) {
  if (!value) return label ? escape(label) : "";
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      const text =
        label && label !== value
          ? `${escape(label)}: ${escape(value)}`
          : escape(value);
      return preview
        ? `<span class="paper-link">${text}</span>`
        : `<a href="${escape(parsed.href)}">${text}</a>`;
    }
  } catch {
    /* Plain text remains visible. */
  }
  return label && label !== value
    ? `${escape(label)}: ${escape(value)}`
    : escape(value);
}
function detailParagraph(value: string, preview?: boolean) {
  return value ? `<p class="detail">${link(value, undefined, preview)}</p>` : "";
}

export function renderPaper(
  data: DocumentData,
  availability?: FontAvailability,
  options?: { preview?: boolean },
) {
  const { profile, letter, language, template } = data;
  const contacts = [profile.email, profile.phone, profile.location]
    .filter(Boolean)
    .map(escape);
  contacts.push(
    ...(profile.items.links ?? [])
      .filter((x) => x.visible)
      .map((x) =>
        link(x.body || x.title, x.body ? x.title : undefined, options?.preview),
      )
      .filter(Boolean),
  );
  const nameText = escape(profile.name || tr(language, "Nama lengkap", "Full name"));
  const nameHeading = options?.preview
    ? `<p class="paper-name">${nameText}</p>`
    : `<h1>${nameText}</h1>`;
  const header = `<header>${nameHeading}${paragraph(data.target)}${contacts.length ? `<p>${contacts.join(" · ")}</p>` : ""}</header>`;
  const fontInfo = resolveFontStack(data, availability);
  const size = resolveDocumentFontSize(data);
  const fontStyle = `font-family:${escape(fontInfo.cssStack)};${size ? `font-size:${Number(size)}pt;` : ""}`;
  if (data.kind === "letter") {
    const body = [
      letter.recipient,
      letter.company,
      letter.opening,
      letter.body,
      letter.closing,
      letter.signature,
    ]
      .map((value) => paragraph(value, "letter-block"))
      .join("");
    return `<article class="paper-doc" data-font="${escape(fontInfo.id)}" data-active-font="${escape(fontInfo.activeFontName)}" lang="${escape(language)}" style="${fontStyle}">${header}${body}</article>`;
  }
  const fallback =
    template.slug === "starter"
      ? (["education", "projects", "skills"] as const)
      : [];
  const base =
    profile.order.join() === entries.join()
      ? (template.settings.order ?? fallback)
      : profile.order;
  const order = [...new Set([...base, ...entries])];
  const body = order
    .filter((key) => key !== "links")
    .map((key) => {
      const items = (profile.items[key] ?? []).filter(
        (x) => x.visible && (x.title || x.detail || x.body),
      );
      if (!items.length) return "";
      const contents = items
        .map(
          (x) =>
            `<div class="entry">${x.title ? `<h3>${escape(x.title)}</h3>` : ""}${detailParagraph(x.detail, options?.preview)}${paragraph(x.body)}</div>`,
        )
        .join("");
      return `<section><h2>${escape(labels[key][language === "id" ? 0 : 1])}</h2>${contents}</section>`;
    })
    .join("");
  const accent = /^#[0-9a-f]{6}$/i.test(template.settings.accent ?? "")
    ? template.settings.accent
    : "#0e6b4a";
  return `<article class="paper-doc ${escape(template.slug)}" data-font="${escape(fontInfo.id)}" data-active-font="${escape(fontInfo.activeFontName)}" lang="${escape(language)}" style="--paper-accent:${accent};${fontStyle}">${header}${body}</article>`;
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cvFonts,
  defaultTemplates,
  documentData,
  newDraft,
  resolveDocumentFontId,
  sample,
  emptyItem,
  type DocumentData,
} from "../lib/model";
import { paperCss, paperPageFooterCss, renderPaper } from "../lib/paper";
import { generatePdf } from "../lib/pdf";

function findPopplerTool(tool: "pdfinfo" | "pdftotext" | "pdffonts"): string | null {
  if (spawnSync(tool, ["-v"]).status === 0) return tool;
  const wingetBase = process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Packages")
    : "";
  if (wingetBase && existsSync(wingetBase)) {
    for (const dir of readdirSync(wingetBase)) {
      if (!dir.toLowerCase().includes("poppler")) continue;
      const pkgDir = join(wingetBase, dir);
      for (const sub of readdirSync(pkgDir)) {
        const candidate = join(pkgDir, sub, "Library", "bin", `${tool}.exe`);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

test("one reading column, distinct headings, safe links with labels, bilingual letters, and page-break rules", () => {
  assert.match(paperCss, /\.paper-doc \.entry\{[^}]*break-inside:avoid/);
  assert.match(paperCss, /\.paper-doc \.detail,\.paper-doc \.entry-right\{[^}]*break-after:avoid/);

  const starter = renderPaper({ ...sample, template: defaultTemplates[1] });
  assert.ok(starter.indexOf("Pendidikan") < starter.indexOf("Pengalaman Kerja"));
  const modern = renderPaper({
    ...sample,
    template: defaultTemplates[2],
    language: "en",
    density: "tight",
    profile: {
      ...sample.profile,
      name: "<script>unsafe</script>",
      headline: "PRODUCT DESIGNER",
      photo: "data:image/jpeg;base64,/9j/4AAQSkZJRg==",
      showPhoto: true,
      items: {
        ...sample.profile.items,
        links: [
          { ...emptyItem, body: "javascript:alert(1)" },
          { ...emptyItem, body: "https://example.com" },
          {
            ...emptyItem,
            title: "Portfolio",
            body: "https://portfolio.example.com",
          },
          {
            ...emptyItem,
            title: "Website",
            body: "https://work.example.com",
          },
          {
            ...emptyItem,
            title: "SIM B1 Aktif",
            body: "",
          },
        ],
        projects: [
          {
            ...emptyItem,
            title: "Web App",
            organization: "Healthi",
            detail: "May 2026",
            linkLabel: "GitHub",
            linkUrl: "https://app.example.com",
            body: "Built **3 modules** and API.",
          },
        ],
        ambassador: [
          {
            ...emptyItem,
            title: "Campus Ambassador",
            organization: "Tech Academy",
            detail: "2025",
          },
        ],
        publications: [
          {
            ...emptyItem,
            title: "First Author",
            organization: "Journal of Web Systems",
            detail: "2025",
            linkLabel: "DOI",
            linkUrl: "https://doi.org/10.1000/test",
            body: "Design Systems for Career Tools.",
          },
        ],
      },
    },
  });
  assert.match(modern, /&lt;script&gt;/);
  assert.doesNotMatch(modern, /href="javascript/);
  assert.match(modern, /href="https:\/\/example\.com\/"/);
  assert.match(
    modern,
    /<a href="https:\/\/portfolio\.example\.com\/" class="link-u">portfolio\.example\.com<\/a>/,
  );
  assert.match(
    modern,
    /<a href="https:\/\/work\.example\.com\/" class="link-u">Website: work\.example\.com<\/a>/,
  );
  assert.match(modern, /SIM B1 Aktif/);
  assert.match(modern, /class="cv-photo"/);
  assert.match(modern, /class="paper-doc modern density-tight"/);
  assert.match(modern, /<a href="https:\/\/app\.example\.com\/">GitHub<\/a>/);
  assert.match(modern, /<strong>3 modules<\/strong>/);
  assert.match(modern, /<ul class="entry-bullets">/);
  assert.match(modern, /class="skills-grid"/);
  assert.match(modern, /Campus Ambassador/);
  assert.match(modern, /Journal of Web Systems/);
  assert.match(modern, /Work Experience/);

  // SVG / non-raster photo payloads are stripped by schema validation
  const svgRejected = documentData.parse({
    ...sample,
    profile: {
      ...sample.profile,
      photo: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      showPhoto: true,
    },
  });
  assert.equal(svgRejected.profile.photo, "");

  for (const tpl of defaultTemplates) {
    const html = renderPaper({ ...sample, template: tpl });
    assert.match(html, /Nadia Pratama/);
    assert.match(html, /Studio Reka/);
    assert.match(html, /Kelas Sore/);
  }

  const footerCss = paperPageFooterCss(sample);
  assert.match(footerCss, /@bottom-left/);
  assert.match(footerCss, /NADIA PRATAMA/);
  assert.match(footerCss, /counter\(page\)/);

  const letterId = newDraft("letter", "id", sample.profile);
  letterId.letter.subject = "Lamaran Pekerjaan Product Designer";
  letterId.letter.attachmentCount = "1 berkas";
  letterId.letter.cityDate = "Surabaya, 19 Desember 2026";
  letterId.letter.biodata = "Nama Lengkap: Nadia Pratama\nDomisili: Surabaya";
  letterId.letter.opening = "Dengan hormat,";
  letterId.letter.body = "Saya melamar posisi Product Designer.";
  letterId.letter.highlights = "**Desain Produk:** Merancang **8 layar** utama.";
  letterId.letter.attachments = "CV terbaru\nPortofolio";
  const letterIdHtml = renderPaper(letterId);
  assert.match(letterIdHtml, /letter-header/);
  assert.match(letterIdHtml, /Lamaran Pekerjaan Product Designer/);
  assert.match(letterIdHtml, /letter-biodata/);
  assert.match(letterIdHtml, /<strong>8 layar<\/strong>/);
  assert.match(letterIdHtml, /Saya melamar posisi Product Designer\./);

  const letter = newDraft("letter", "en", sample.profile);
  letter.letter.body = "I am applying for this position.";
  assert.match(renderPaper(letter), /applying for this position/);
});

test("CV font model maps all 9 IDs (Inter default), preserves legacy sans/serif, ignores raw CSS, and synchronizes fallback", () => {
  // Default Arahin Signature and Modern ATS drafts use bundled Inter
  assert.equal(resolveDocumentFontId(newDraft("cv", "id")), "inter");
  assert.equal(
    resolveDocumentFontId({ ...newDraft("cv", "id"), template: defaultTemplates[2] }),
    "inter",
  );

  // Legacy sans -> Inter, legacy serif -> Georgia
  const legacySans = documentData.parse({
    ...sample,
    template: { ...defaultTemplates[0], settings: { font: "sans" } },
  });
  const legacySerif = documentData.parse({
    ...sample,
    template: { ...defaultTemplates[0], settings: { font: "serif" } },
  });
  assert.equal(resolveDocumentFontId(legacySans), "inter");
  assert.equal(resolveDocumentFontId(legacySerif), "georgia");
  assert.match(renderPaper(legacySerif), /data-font="georgia"/);

  // Raw CSS / arbitrary font strings from client are safely ignored
  const untrusted = documentData.parse({
    ...sample,
    font: "Comic Sans MS; background:url(javascript:1)",
    fontFamily: "Papyrus",
  });
  assert.equal(untrusted.font, undefined);
  assert.equal(resolveDocumentFontId(untrusted), "inter");
  const untrustedHtml = renderPaper({
    ...sample,
    font: "Comic Sans; color:red" as never,
  });
  assert.doesNotMatch(untrustedHtml, /Comic Sans/);
  assert.match(untrustedHtml, /data-font="inter"/);

  // Every allowed font ID renders cleanly and switches cleanly on fallback
  for (const font of cvFonts) {
    const htmlAvailable = renderPaper(
      { ...sample, font: font.id, fontSize: 11 },
      { [font.id]: true },
    );
    assert.match(htmlAvailable, new RegExp(`data-font="${font.id}"`));
    assert.match(
      htmlAvailable,
      new RegExp(`data-active-font="${font.label}"`),
    );
    assert.match(htmlAvailable, /font-size:11pt;/);

    const htmlFallback = renderPaper(
      { ...sample, font: font.id },
      { [font.id]: false },
    );
    assert.match(
      htmlFallback,
      new RegExp(`data-active-font="${font.fallbackName}"`),
    );
    if (!font.bundled) {
      assert.doesNotMatch(
        htmlFallback,
        new RegExp(`font-family:${font.label}\\b`),
      );
    }
  }
});

test("Chromium produces readable A4 PDFs with selectable text and verified embedded fonts (Arial, Serif, and OFL fallback)", async (context) => {
  const chromium = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  if (!chromium && !process.env.TEST_PDF) {
    context.skip("Set TEST_PDF=1 after installing Chromium");
    return;
  }
  const pdfinfo = findPopplerTool("pdfinfo");
  const pdftotext = findPopplerTool("pdftotext");
  const pdffonts = findPopplerTool("pdffonts");
  const folder = mkdtempSync(join(tmpdir(), "arahincv-pdf-"));
  try {
    const cv = structuredClone(sample);
    cv.profile.items.links = [
      { ...emptyItem, title: "Portofolio", body: "https://example.com/portfolio" },
    ];
    const longSerif = structuredClone(cv);
    longSerif.font = "georgia";
    longSerif.fontSize = 11;
    longSerif.profile.items.experience = Array.from({ length: 25 }, (_, index) => ({
      ...emptyItem,
      title: `Role ${index + 1}`,
      detail: `Company ${index + 1} · 2024`,
      body: "• This entry describes contributions and results.\n• Improved workflow quality and delivery speed.",
    }));
    const fallbackCv = structuredClone(cv);
    fallbackCv.font = "aptos";
    const letter = newDraft("letter", "en", sample.profile);
    letter.letter.body = "I am applying for the design role.";

    const cases: [string, DocumentData, string, Record<string, boolean>?][] = [
      ["cv", cv, "Nadia Pratama"],
      ["long", longSerif, "Role 25"],
      ["fallback", fallbackCv, "Nadia Pratama", { aptos: false }],
      ["letter", letter, letter.letter.body],
    ];
    for (const [name, document, expected, availability] of cases) {
      const file = join(folder, `${name}.pdf`);
      const pdf = await generatePdf(document, availability);
      assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
      writeFileSync(file, pdf);
      if (!pdfinfo || !pdftotext) continue;
      const info = execFileSync(pdfinfo, [file], { encoding: "utf8" });
      assert.match(info, /Page size:.*\(A4\)/);
      const pages = Number(info.match(/Pages:\s+(\d+)/)?.[1]);
      assert.ok(name === "long" ? pages > 1 : pages === 1);
      const extracted = execFileSync(pdftotext, [file, "-"], {
        encoding: "utf8",
      });
      assert.ok(extracted.includes(expected));
      if (name === "cv") {
        assert.ok(
          extracted.indexOf("Tentang Saya") < extracted.indexOf("Pengalaman"),
        );
        assert.match(
          pdf.toString("latin1"),
          /https:\/\/example\.com\/portfolio/,
        );
      }
      if (pdffonts) {
        const fontsOut = execFileSync(pdffonts, [file], { encoding: "utf8" });
        if (name === "fallback") {
          assert.match(fontsOut, /Carlito/i);
        }
      }
      assert.doesNotMatch(extracted, /Pengalaman\s*\f/);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

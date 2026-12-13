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
import { paperCss, renderPaper } from "../lib/paper";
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
  assert.match(paperCss, /\.paper-doc \.detail\{[^}]*break-after:avoid/);

  const starter = renderPaper({ ...sample, template: defaultTemplates[1] });
  assert.ok(starter.indexOf("Pendidikan") < starter.indexOf("Pengalaman"));
  const modern = renderPaper({
    ...sample,
    template: defaultTemplates[2],
    language: "en",
    profile: {
      ...sample.profile,
      name: "<script>unsafe</script>",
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
        ],
        projects: [
          {
            ...emptyItem,
            title: "Web App",
            detail: "https://app.example.com",
            body: "Built UI and API.",
          },
        ],
      },
    },
  });
  assert.match(modern, /&lt;script&gt;/);
  assert.doesNotMatch(modern, /href="javascript/);
  assert.match(modern, /href="https:\/\/example\.com\//);
  assert.match(
    modern,
    /<a href="https:\/\/portfolio\.example\.com\/">Portfolio: https:\/\/portfolio\.example\.com<\/a>/,
  );
  assert.match(
    modern,
    /<p class="detail"><a href="https:\/\/app\.example\.com\/">https:\/\/app\.example\.com<\/a><\/p>/,
  );
  assert.match(modern, /Experience/);

  for (const tpl of defaultTemplates) {
    const html = renderPaper({ ...sample, template: tpl });
    assert.match(html, /Nadia Pratama/);
    assert.match(html, /Studio Reka/);
    assert.match(html, /Kelas Sore/);
  }

  const letterId = newDraft("letter", "id", sample.profile);
  letterId.letter.opening = "Dengan hormat,";
  letterId.letter.body = "Saya melamar posisi Product Designer.";
  assert.match(renderPaper(letterId), /Dengan hormat,/);
  assert.match(renderPaper(letterId), /Saya melamar posisi Product Designer\./);

  const letter = newDraft("letter", "en", sample.profile);
  letter.letter.body = "I am applying for this position.";
  assert.match(renderPaper(letter), /applying for this position/);
});

test("CV font model maps all 8 IDs, preserves legacy sans/serif, ignores raw CSS, and synchronizes fallback", () => {
  // Default Classic ATS and Modern ATS drafts use Arial
  assert.equal(resolveDocumentFontId(newDraft("cv", "id")), "arial");
  assert.equal(
    resolveDocumentFontId({ ...newDraft("cv", "id"), template: defaultTemplates[2] }),
    "arial",
  );

  // Legacy sans -> Arial, legacy serif -> Georgia
  const legacySans = documentData.parse({
    ...sample,
    template: { ...defaultTemplates[0], settings: { font: "sans" } },
  });
  const legacySerif = documentData.parse({
    ...sample,
    template: { ...defaultTemplates[0], settings: { font: "serif" } },
  });
  assert.equal(resolveDocumentFontId(legacySans), "arial");
  assert.equal(resolveDocumentFontId(legacySerif), "georgia");
  assert.match(renderPaper(legacySerif), /data-font="georgia"/);

  // Raw CSS / arbitrary font strings from client are safely ignored
  const untrusted = documentData.parse({
    ...sample,
    font: "Comic Sans MS; background:url(javascript:1)",
    fontFamily: "Papyrus",
  });
  assert.equal(untrusted.font, undefined);
  assert.equal(resolveDocumentFontId(untrusted), "arial");
  const untrustedHtml = renderPaper({
    ...sample,
    font: "Comic Sans; color:red" as never,
  });
  assert.doesNotMatch(untrustedHtml, /Comic Sans/);
  assert.match(untrustedHtml, /data-font="arial"/);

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
    assert.doesNotMatch(
      htmlFallback,
      new RegExp(`font-family:${font.label}\\b`),
    );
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

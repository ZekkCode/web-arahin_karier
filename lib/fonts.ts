import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { cvFonts, type CvFontId, type FontAvailability } from "./model";

const FILE_PATTERNS: Record<CvFontId, RegExp> = {
  inter: /^inter/i,
  arial: /^arial(\.ttf|\.ttc|bd\.ttf)?$/i,
  calibri: /^calibri(\.ttf|\.ttc|b\.ttf)?$/i,
  helvetica: /^helv(etica)?(\.ttf|\.ttc|\.otf|\.dfont)?$/i,
  aptos: /^aptos([-_]?regular)?(\.ttf|\.ttc|\.otf)?$/i,
  "times-new-roman": /^(times|times\s*new\s*roman)(\.ttf|\.ttc|bd\.ttf)?$/i,
  cambria: /^cambria(\.ttc|\.ttf|b\.ttf)?$/i,
  georgia: /^georgia(\.ttf|\.ttc|b\.ttf)?$/i,
  garamond: /^(gara|garamond)(\.ttf|\.ttc|\.otf)?$/i,
};

function candidateFontDirs(): string[] {
  const home = homedir();
  if (process.platform === "win32") {
    const winDir = process.env.WINDIR || "C:\\Windows";
    const localApp =
      process.env.LOCALAPPDATA || join(home, "AppData", "Local");
    return [
      join(winDir, "Fonts"),
      join(localApp, "Microsoft", "Windows", "Fonts"),
    ];
  }
  if (process.platform === "darwin") {
    return [
      "/System/Library/Fonts",
      "/System/Library/Fonts/Supplemental",
      "/Library/Fonts",
      join(home, "Library", "Fonts"),
    ];
  }
  return [
    "/usr/share/fonts",
    "/usr/local/share/fonts",
    join(home, ".local", "share", "fonts"),
    join(home, ".fonts"),
  ];
}

function scanFontFiles(dir: string, depth = 0, out: string[] = []): string[] {
  if (depth > 3 || !existsSync(dir)) return out;
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        scanFontFiles(join(dir, entry.name), depth + 1, out);
      } else if (entry.isFile()) {
        out.push(entry.name);
      }
    }
  } catch {
    /* Ignore unreadable system directories */
  }
  return out;
}

let cachedFiles: string[] | null = null;

export function getSystemFontAvailability(): FontAvailability {
  const simulatedMissing = new Set(
    (process.env.ARAHIN_SIMULATE_MISSING_FONTS || "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
  if (!cachedFiles) {
    cachedFiles = [];
    for (const dir of candidateFontDirs()) {
      scanFontFiles(dir, 0, cachedFiles);
    }
  }
  const result: FontAvailability = {};
  for (const font of cvFonts) {
    if (
      simulatedMissing.has("all") ||
      simulatedMissing.has(font.id)
    ) {
      result[font.id] = false;
      continue;
    }
    if (font.bundled) {
      result[font.id] = true;
      continue;
    }
    const pattern = FILE_PATTERNS[font.id];
    result[font.id] = cachedFiles.some((name) => pattern.test(name));
  }
  return result;
}

const fontDataCache = new Map<string, string>();

export function embeddedFallbackFontCss(fallbackSlug: string, familyName: string): string {
  const rules: string[] = [];
  const isInter = fallbackSlug === "inter";
  const weights: readonly number[] = isInter ? [400, 500, 600, 700] : [400, 700];
  const ext = isInter ? "woff" : "woff2";
  const mime = isInter ? "font/woff" : "font/woff2";
  for (const weight of weights) {
    const fileName = `${fallbackSlug}-latin-${weight}-normal.${ext}`;
    let b64 = fontDataCache.get(fileName);
    if (b64 === undefined) {
      const fullPath = resolve(process.cwd(), "public", "fonts", fileName);
      if (existsSync(fullPath)) {
        b64 = readFileSync(fullPath).toString("base64");
        fontDataCache.set(fileName, b64);
      } else {
        b64 = "";
      }
    }
    if (b64) {
      rules.push(
        `@font-face{font-family:"${familyName}";font-style:normal;font-weight:${weight};src:url("data:${mime};base64,${b64}") format("${ext}");}`,
      );
    }
  }
  return rules.join("");
}

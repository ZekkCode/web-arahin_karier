import type { Browser } from "playwright";
import { embeddedFallbackFontCss, getSystemFontAvailability } from "./fonts";
import { type DocumentData, type FontAvailability } from "./model";
import { paperCss, paperPageFooterCss, renderPaper, resolveFontStack } from "./paper";

export class PdfBusyError extends Error {
  readonly status = 503;
  readonly code = "PDF_BUSY";
  readonly retryAfterSec: number;

  constructor(retryAfterSec = 5) {
    super("PDF_BUSY");
    this.name = "PdfBusyError";
    this.retryAfterSec = retryAfterSec;
  }
}

function parseLimit(raw: string | undefined, fallback: number, min: number, max: number) {
  if (!raw || !/^\d+$/.test(raw.trim())) return fallback;
  return Math.min(max, Math.max(min, Number(raw.trim())));
}

type QueueWaiter = {
  resolve: () => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

export class PdfConcurrencyLimiter {
  private active = 0;
  private readonly queue: QueueWaiter[] = [];

  constructor(
    private readonly maxConcurrency: number,
    private readonly maxQueue: number,
    private readonly queueTimeoutMs = 20_000,
  ) {}

  stats() {
    return {
      active: this.active,
      queued: this.queue.length,
      maxConcurrency: this.maxConcurrency,
      maxQueue: this.maxQueue,
    };
  }

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrency) {
      if (this.queue.length >= this.maxQueue) {
        throw new PdfBusyError(5);
      }
      await new Promise<void>((resolve, reject) => {
        const waiter: QueueWaiter = {
          resolve: () => {
            clearTimeout(waiter.timer);
            resolve();
          },
          reject: (err) => {
            clearTimeout(waiter.timer);
            reject(err);
          },
          timer: setTimeout(() => {
            const idx = this.queue.indexOf(waiter);
            if (idx >= 0) this.queue.splice(idx, 1);
            reject(new PdfBusyError(5));
          }, this.queueTimeoutMs),
        };
        this.queue.push(waiter);
      });
    }

    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next.resolve();
    }
  }
}

const defaultLimiter = new PdfConcurrencyLimiter(
  parseLimit(process.env.PDF_MAX_CONCURRENCY, 2, 1, 8),
  parseLimit(process.env.PDF_MAX_QUEUE, 12, 0, 64),
  parseLimit(process.env.PDF_QUEUE_TIMEOUT_MS, 20_000, 1000, 60_000),
);

let sharedBrowserPromise: Promise<Browser> | null = null;
let idleCloseTimer: ReturnType<typeof setTimeout> | null = null;
const BROWSER_IDLE_TTL_MS = 120_000;

function scheduleIdleBrowserClose() {
  if (idleCloseTimer) clearTimeout(idleCloseTimer);
  idleCloseTimer = setTimeout(() => {
    const s = defaultLimiter.stats();
    if (s.active === 0 && s.queued === 0 && sharedBrowserPromise) {
      const closing = sharedBrowserPromise;
      sharedBrowserPromise = null;
      void closing.then((b) => b.close().catch(() => {})).catch(() => {});
    }
  }, BROWSER_IDLE_TTL_MS);
  if (typeof idleCloseTimer.unref === "function") idleCloseTimer.unref();
}

async function getSharedBrowser(): Promise<Browser> {
  if (sharedBrowserPromise) {
    try {
      const existing = await sharedBrowserPromise;
      if (existing.isConnected()) return existing;
    } catch {
      // Fall through to launch a fresh browser instance
    }
    sharedBrowserPromise = null;
  }

  sharedBrowserPromise = (async () => {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    });
    browser.on("disconnected", () => {
      sharedBrowserPromise = null;
    });
    return browser;
  })();

  return sharedBrowserPromise;
}

export function getPdfPoolStats() {
  return {
    ...defaultLimiter.stats(),
    workerOffload: Boolean(process.env.PDF_WORKER_URL?.trim()),
  };
}

export function buildPdfDocumentHtml(
  data: DocumentData,
  availabilityOverride?: FontAvailability,
) {
  const availability = availabilityOverride ?? getSystemFontAvailability();
  const fontInfo = resolveFontStack(data, availability);
  const embeddedCss = embeddedFallbackFontCss(
    fontInfo.entry.fallbackSlug,
    fontInfo.entry.fallbackName,
  );
  return `<!doctype html><html lang="${data.language}"><head><meta charset="utf-8"><style>body{margin:0}${paperCss}${paperPageFooterCss(data)}${embeddedCss}</style></head><body>${renderPaper(data, availability)}</body></html>`;
}

export async function renderHtmlToPdfLocal(html: string): Promise<Buffer> {
  return defaultLimiter.run(async () => {
    const browser = await getSharedBrowser();
    const context = await browser.newContext({
      javaScriptEnabled: false,
      offline: true,
    });
    try {
      const page = await context.newPage();
      await page.route("**/*", (route) => route.abort());
      await page.setContent(html, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      const pdfBytes = await page.pdf({
        format: "A4",
        preferCSSPageSize: true,
        printBackground: true,
        tagged: true,
      });
      return Buffer.from(pdfBytes);
    } finally {
      await context.close().catch(() => {});
      scheduleIdleBrowserClose();
    }
  });
}

async function renderHtmlViaWorker(
  workerUrl: string,
  html: string,
): Promise<Buffer> {
  const secret = process.env.PDF_WORKER_SECRET?.trim() || "";
  const response = await fetch(workerUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(secret ? { "x-pdf-worker-secret": secret } : {}),
    },
    body: JSON.stringify({ html }),
    signal: AbortSignal.timeout(25_000),
  });
  if (response.status === 429 || response.status === 503) {
    const retryAfter = Number(response.headers.get("retry-after") || 5) || 5;
    throw new PdfBusyError(retryAfter);
  }
  if (!response.ok) {
    throw new Error(`PDF_WORKER_FAILED_${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function generatePdf(
  data: DocumentData,
  availabilityOverride?: FontAvailability,
): Promise<Buffer> {
  const html = buildPdfDocumentHtml(data, availabilityOverride);
  const workerUrl = process.env.PDF_WORKER_URL?.trim();
  if (workerUrl && /^https?:\/\//i.test(workerUrl)) {
    return renderHtmlViaWorker(workerUrl, html);
  }
  return renderHtmlToPdfLocal(html);
}

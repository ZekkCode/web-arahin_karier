import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { getPdfPoolStats, PdfBusyError, renderHtmlToPdfLocal } from "../lib/pdf";

const PORT = Number(process.env.PDF_WORKER_PORT || 4100);
const HOST = process.env.PDF_WORKER_HOST || "0.0.0.0";
const MAX_BODY_BYTES = 512 * 1024; // 512 KB HTML limit

function isAuthorized(provided: string | string[] | undefined): boolean {
  const expected = process.env.PDF_WORKER_SECRET?.trim();
  if (!expected) return true;
  const raw = Array.isArray(provided) ? provided[0] : provided;
  if (!raw) return false;
  const a = Buffer.from(raw, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", role: "pdf-worker", pool: getPdfPoolStats() }));
    return;
  }

  if (req.method !== "POST" || req.url !== "/render") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "NOT_FOUND" }));
    return;
  }

  if (!isAuthorized(req.headers["x-pdf-worker-secret"])) {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "FORBIDDEN" }));
    return;
  }

  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "PAYLOAD_TOO_LARGE" }));
        return;
      }
      chunks.push(buf);
    }
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
      html?: unknown;
    };
    if (typeof parsed.html !== "string" || parsed.html.length < 32) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "INVALID_HTML" }));
      return;
    }

    const pdf = await renderHtmlToPdfLocal(parsed.html);
    res.writeHead(200, {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdf.length),
      "Cache-Control": "no-store",
    });
    res.end(pdf);
  } catch (error) {
    if (error instanceof PdfBusyError) {
      res.writeHead(503, {
        "Content-Type": "application/json",
        "Retry-After": String(error.retryAfterSec),
      });
      res.end(JSON.stringify({ error: "PDF_BUSY" }));
      return;
    }
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "PDF_RENDER_FAILED" }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Arahin Karier PDF worker listening on http://${HOST}:${PORT}`);
});

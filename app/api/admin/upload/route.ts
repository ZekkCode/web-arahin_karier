import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  answer,
  checkOrigin,
  Problem,
  recordAuditEvent,
  requireAdmin,
  serviceClient,
} from "@/lib/server";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/svg+xml": "svg",
};

function verifyFileMagic(mime: string, buf: Buffer): boolean {
  if (mime === "image/png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === "image/jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mime === "image/svg+xml") {
    const text = buf.toString("utf8").trim();
    if (!/<svg[\s>]/i.test(text)) return false;
    if (
      /<\s*(script|foreignObject|iframe|object|embed)\b/i.test(text) ||
      /\bon[a-z]+\s*=/i.test(text) ||
      /javascript\s*:/i.test(text) ||
      /data\s*:\s*text\/html/i.test(text)
    ) {
      return false;
    }
    return true;
  }
  return false;
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const ip = getClientIp(request);
    const limit = checkRateLimit(`upload:${ip}`, 30, 5 * 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { code: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
      );
    }
    const { user } = await requireAdmin("content:write");
    const form = await request.formData();
    const file = form.get("file");
    const folderRaw = String(form.get("folder") || "misc").trim();
    const folder =
      folderRaw === "logos" || folderRaw === "services" || folderRaw === "promos"
        ? folderRaw
        : "misc";

    if (!(file instanceof File)) {
      throw new Problem(400, "INVALID_INPUT");
    }
    const ext = ALLOWED_MIME[file.type];
    if (!ext) {
      throw new Problem(400, "UNSUPPORTED_FILE_TYPE");
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      throw new Problem(400, "FILE_TOO_LARGE");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!verifyFileMagic(file.type, buffer)) {
      throw new Problem(400, "UNSUPPORTED_FILE_TYPE");
    }
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;
    const server = serviceClient();
    const bucket = server.storage.from("cms-assets");

    const { error } = await bucket.upload(path, buffer, {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });
    if (error) throw error;

    const {
      data: { publicUrl },
    } = bucket.getPublicUrl(path);

    await recordAuditEvent({
      actorId: user.id,
      action: "cms_asset_upload",
      entityType: "cms_asset",
      entityId: path,
      metadata: { folder, mime: file.type, bytes: file.size },
    });

    return NextResponse.json({ ok: true, url: publicUrl, path });
  } catch (error) {
    return answer(error);
  }
}

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteName } from "@/lib/site";

export const alt = "Arahin Karier - Career Guidance & Personal Branding";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const icon = await readFile(
    join(process.cwd(), "public", "branding", "logo-mark-badge.png"),
    "base64",
  );
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-start",
          width: "100%",
          height: "100%",
          padding: "72px 96px",
          background: "#0B4626",
          color: "#ffffff",
          borderBottom: "14px solid #F9C80E",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "28px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/png;base64,${icon}`}
            width={132}
            height={132}
            alt=""
            style={{ borderRadius: 28, border: "2px solid rgba(255,255,255,0.16)" }}
          />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 88, fontWeight: 700, lineHeight: 1.05 }}>
              {siteName}
            </div>
            <div
              style={{
                fontSize: 28,
                color: "#F9C80E",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginTop: 8,
                fontWeight: 600,
              }}
            >
              Career Guidance & Personal Branding
            </div>
          </div>
        </div>
        <div style={{ fontSize: 38, color: "#d1fae5", marginTop: 42 }}>
          Editor CV ATS mandiri, surat lamaran, dan jasa penulisan karier
        </div>
        <div style={{ display: "flex", gap: "12px", marginTop: 36 }}>
          <div style={{ width: 20, height: 20, borderRadius: 99, background: "#0B4626", border: "2px solid #ffffff" }} />
          <div style={{ width: 20, height: 20, borderRadius: 99, background: "#1EB963" }} />
          <div style={{ width: 20, height: 20, borderRadius: 99, background: "#F9C80E" }} />
        </div>
      </div>
    ),
    size,
  );
}

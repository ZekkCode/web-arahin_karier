import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteName } from "@/lib/site";

export const alt = "Arahin Karier - Editor CV ATS & Jasa CV";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Centered safe-zone OG card (540x540 optical core inside 1200x630) so both
 * WhatsApp square crops and wide X/LinkedIn/Telegram previews frame the AK logo
 * and brand name cleanly with zero clipped edges.
 */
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
          alignItems: "center",
          width: "100%",
          height: "100%",
          padding: "48px",
          background:
            "linear-gradient(145deg, #062a1b 0%, #0b4626 56%, #073320 100%)",
          color: "#ffffff",
          borderTop: "8px solid #1EB963",
          borderBottom: "10px solid #F9C80E",
          textAlign: "center",
        }}
      >
        {/* Centered square safe-zone for WhatsApp / Telegram compact previews */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            maxWidth: "560px",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/png;base64,${icon}`}
            width={240}
            height={240}
            alt=""
            style={{
              borderRadius: 48,
              border: "3px solid rgba(255,255,255,0.18)",
              boxShadow: "0 20px 52px rgba(0,0,0,0.42)",
            }}
          />
          <div
            style={{
              fontSize: 62,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              marginTop: 28,
              color: "#ffffff",
            }}
          >
            {siteName}
          </div>
          <div
            style={{
              fontSize: 28,
              fontWeight: 600,
              color: "#a7f3d0",
              marginTop: 12,
              lineHeight: 1.3,
            }}
          >
            Editor CV ATS &amp; Jasa CV
          </div>
        </div>
      </div>
    ),
    size,
  );
}

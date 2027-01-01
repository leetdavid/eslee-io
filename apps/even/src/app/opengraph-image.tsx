import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Even: split the bill and see who owes whom";
export const contentType = "image/png";
export const size = { height: 630, width: 1200 };

const font = (name: string) => readFile(join(process.cwd(), "src/app/fonts", name));

/** The landing page's headline over its level, which is drawn again because this renderer has no CSS classes. */
export default async function OpenGraphImage() {
  const [bold, medium] = await Promise.all([
    font("archivo-bold.woff"),
    font("archivo-medium.woff"),
  ]);
  return new ImageResponse(
    <div
      style={{
        background: "#eceeef",
        color: "#17191b",
        display: "flex",
        flexDirection: "column",
        fontFamily: "Archivo",
        height: "100%",
        overflow: "hidden",
        padding: "64px 72px",
        position: "relative",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", fontSize: 94, fontWeight: 700 }}>
        <div style={{ letterSpacing: "-0.03em", lineHeight: 1.06 }}>Split the bill.</div>
        <div style={{ letterSpacing: "-0.03em", lineHeight: 1.06 }}>See who owes whom.</div>
      </div>
      <div style={{ color: "#555c61", fontSize: 34, fontWeight: 500, marginTop: 28 }}>
        even.eslee.io
      </div>
      <svg
        width="1296"
        height="190"
        viewBox="0 0 1296 190"
        role="presentation"
        style={{ left: -48, position: "absolute", top: 384, transform: "rotate(-0.9deg)" }}
      >
        <rect width="1296" height="190" fill="#ffd21f" />
        <path d="M0 28h1296M0 162h1296" stroke="#e0b400" strokeWidth="3" />
        <circle cx="178" cy="95" r="50" fill="#17191b" />
        <circle cx="178" cy="95" r="40" fill="#c9e265" />
        <path d="M138 82h80M138 108h80" stroke="#17191b" strokeWidth="4" />
        <rect x="165" y="85" width="26" height="20" rx="10" fill="#f4fbd7" />
        <rect x="428" y="43" width="440" height="104" rx="52" fill="#17191b" />
        <rect x="441" y="56" width="414" height="78" rx="39" fill="#c9e265" />
        <rect x="600" y="65" width="116" height="60" rx="30" fill="#f4fbd7" />
        <path d="M577 56v78M719 56v78" stroke="#17191b" strokeWidth="4" />
        <circle cx="1118" cy="95" r="50" fill="#17191b" />
        <circle cx="1118" cy="95" r="40" fill="#c9e265" />
        <path d="M1078 82h80M1078 108h80" stroke="#17191b" strokeWidth="4" />
        <rect x="1105" y="85" width="26" height="20" rx="10" fill="#f4fbd7" />
      </svg>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Archivo", data: bold, weight: 700 },
        { name: "Archivo", data: medium, weight: 500 },
      ],
    },
  );
}

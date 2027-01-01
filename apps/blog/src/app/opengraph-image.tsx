import { ImageResponse } from "next/og";

export const alt = "David E. S. Lee - Blog";
export const contentType = "image/png";
export const size = { height: 630, width: 1200 };

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        background: "#faf9f6",
        color: "#292826",
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: "72px",
        width: "100%",
      }}
    >
      <div style={{ color: "#292826", fontSize: 30 }}>DAVID E. S. LEE / BLOG</div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 84, letterSpacing: "-0.04em", lineHeight: 1.08 }}>
          Building software with care.
        </div>
        <div style={{ color: "#6f6c66", fontSize: 36, marginTop: 28 }}>
          Software engineering, systems, and products that last.
        </div>
      </div>
    </div>,
    size,
  );
}

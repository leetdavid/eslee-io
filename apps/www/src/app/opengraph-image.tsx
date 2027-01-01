import { ImageResponse } from "next/og";

export const alt = "David E. S. Lee, software engineer";
export const contentType = "image/png";
export const size = { height: 630, width: 1200 };

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        background: "#ffffff",
        color: "#0a0a0a",
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: "72px",
        width: "100%",
      }}
    >
      <div style={{ color: "#737373", fontSize: 30 }}>eslee.io</div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 120, letterSpacing: "-0.04em", lineHeight: 1.08 }}>
          david e. s. lee
        </div>
        <div style={{ color: "#737373", fontSize: 36, marginTop: 28 }}>
          general purpose software engineer.
        </div>
      </div>
    </div>,
    size,
  );
}

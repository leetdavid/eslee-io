import { ImageResponse } from "next/og";

export const alt = "Yomi, a Japanese study tool";
export const contentType = "image/png";
export const size = { height: 630, width: 1200 };

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        background: "#111111",
        color: "#ffffff",
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: "72px",
        width: "100%",
      }}
    >
      <div style={{ color: "#a1a1a1", fontSize: 30 }}>yomi.eslee.io</div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 120, letterSpacing: "-0.04em", lineHeight: 1.08 }}>よみ yomi</div>
        <div style={{ color: "#a1a1a1", fontSize: 36, marginTop: 28 }}>
          Translate, read with furigana, and save clips to study.
        </div>
      </div>
    </div>,
    size,
  );
}

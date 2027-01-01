import { ImageResponse } from "next/og";

export const alt = "A slot machine for deciding where to eat";
export const contentType = "image/png";
export const size = { height: 630, width: 1200 };

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        background: "linear-gradient(180deg, #3a2014 0%, #140b07 70%)",
        color: "#f3ead7",
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: "72px",
        width: "100%",
      }}
    >
      <div style={{ color: "#f5c542", fontSize: 30 }}>lunch.eslee.io</div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 120, letterSpacing: "-0.04em", lineHeight: 1.08 }}>
          where do we eat
        </div>
        <div style={{ color: "#b8a58c", fontSize: 36, marginTop: 28 }}>
          Can't decide? Pull the lever.
        </div>
      </div>
    </div>,
    size,
  );
}

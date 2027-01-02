import { ImageResponse } from "next/og";

export const size = { width: 96, height: 96 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        alignItems: "center",
        background: "#0a0a0a",
        borderRadius: 20,
        color: "#ffffff",
        display: "flex",
        fontSize: 68,
        height: "100%",
        justifyContent: "center",
        paddingBottom: 6,
        width: "100%",
      }}
    >
      e
    </div>,
    size,
  );
}

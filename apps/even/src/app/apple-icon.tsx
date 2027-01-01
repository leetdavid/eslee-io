import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The logo without rounded corners, because a phone rounds them itself. */
export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#ffd21f" }}>
      <svg width="180" height="180" viewBox="0 0 28 28" role="presentation">
        <rect x="3" y="8" width="22" height="12" rx="6" fill="#17191b" />
        <rect x="5" y="10" width="18" height="8" rx="4" fill="#c9e265" />
        <rect x="11" y="11" width="6" height="6" rx="3" fill="#f4fbd7" />
        <path d="M9.5 10v8M18.5 10v8" stroke="#17191b" strokeWidth="1.5" />
      </svg>
    </div>,
    size,
  );
}

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Date a Globe: how old is that globe?";

const asset = (...parts: string[]) => join(process.cwd(), ...parts);

export default async function Image() {
  const [bold, light, hero] = await Promise.all([
    readFile(asset("src/app/fonts", "geologica-600.woff")),
    readFile(asset("src/app/fonts", "geologica-400.woff")),
    readFile(asset("public/brand", "hero.svg")),
  ]);

  return new ImageResponse(
    <div
      style={{
        alignItems: "center",
        background: "#efeee9",
        color: "#161513",
        display: "flex",
        height: "100%",
        justifyContent: "space-between",
        padding: "0 72px",
        width: "100%",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
        <div style={{ fontSize: 84, fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1.02 }}>
          How old is that globe?
        </div>
        <div style={{ color: "#6e6a62", fontSize: 32, lineHeight: 1.35, marginTop: 28 }}>
          Answer yes or no about what it shows and find out when it was printed.
        </div>
      </div>
      {/* biome-ignore lint/performance/noImgElement: the image renderer takes a plain img */}
      <img
        src={`data:image/svg+xml;base64,${hero.toString("base64")}`}
        width={480}
        height={480}
        alt=""
      />
    </div>,
    {
      ...size,
      fonts: [
        { name: "Geologica", data: bold, weight: 600 },
        { name: "Geologica", data: light, weight: 400 },
      ],
    },
  );
}

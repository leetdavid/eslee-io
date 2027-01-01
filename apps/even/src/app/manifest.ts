import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Even",
    short_name: "Even",
    description: "Split the bill and see who owes whom.",
    start_url: "/app",
    display: "standalone",
    background_color: "#eceeef",
    theme_color: "#ffd21f",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}

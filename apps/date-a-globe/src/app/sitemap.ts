import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/play", "/add"].map((path) => ({ url: `https://dateaglobe.eslee.io${path}` }));
}

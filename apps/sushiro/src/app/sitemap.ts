import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/plan", "/map", "/stats", "/tickets"].map((path) => ({
    url: `https://sushiro.eslee.io${path}`,
  }));
}

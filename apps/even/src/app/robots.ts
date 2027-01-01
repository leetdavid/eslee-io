import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // The signed-in pages stay crawlable, so that a crawler can read that they ask for no index.
  return {
    rules: { allow: "/", userAgent: "*" },
    sitemap: "https://even.eslee.io/sitemap.xml",
  };
}

import type { MetadataRoute } from "next";
import { getImageUrl } from "@/lib/cms-utils";
import { api } from "@/trpc/server";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const photos = await api.photos.getAll();

  return [
    {
      url: "https://photography.eslee.io",
      images: photos.map(({ sizes, url }) => getImageUrl(sizes?.feature?.url || url)),
    },
  ];
}

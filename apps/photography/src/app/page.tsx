import type { Metadata } from "next";
import { cache } from "react";
import { PhotoGallery } from "@/components/gallery";
import { ThemeToggle } from "@/components/theme-toggle";
import { getImageUrl } from "@/lib/cms-utils";
import { api, HydrateClient } from "@/trpc/server";

// The metadata and the page share one query per request.
const getPhotos = cache(() => api.photos.getAll());

// A shared link shows the newest photo.
export async function generateMetadata(): Promise<Metadata> {
  const [newest] = await getPhotos();
  const image = newest?.sizes?.feature;

  return {
    openGraph: {
      siteName: "David E. S. Lee - Photography",
      type: "website",
      url: "./",
      images: image?.url
        ? [
            {
              url: getImageUrl(image.url),
              width: image.width ?? undefined,
              height: image.height ?? undefined,
              alt: newest?.title ?? undefined,
            },
          ]
        : undefined,
    },
  };
}

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "David E. S. Lee - Photography",
  url: "https://photography.eslee.io",
};

export default async function Home() {
  const photos = await getPhotos();

  return (
    <HydrateClient>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD built from our own constants
        dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }}
      />
      <main className="min-h-screen bg-white font-sans text-black transition-colors duration-300 dark:bg-black dark:text-white">
        <header className="sticky top-0 z-50 w-full border-gray-200 border-b bg-white/80 backdrop-blur-md dark:border-gray-800 dark:bg-black/80">
          <div className="flex h-16 items-center justify-between px-6">
            <h1 className="font-bold font-mono text-gray-900 text-sm uppercase tracking-widest dark:text-gray-100">
              ESLEE / PHOTOGRAPHY
            </h1>
            <div className="flex items-center gap-6">
              <ThemeToggle />
            </div>
          </div>
        </header>

        <div className="w-full">
          <PhotoGallery initialPhotos={photos} />
        </div>
      </main>
    </HydrateClient>
  );
}

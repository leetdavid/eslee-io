import type { MetadataRoute } from "next";
import { getPublishedPosts } from "@/server/posts";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getPublishedPosts();
  const newest = (dates: string[]) => dates.toSorted().at(-1);
  // Only topics that have a post: the others are empty pages.
  const tagSlugs = new Set(posts.flatMap(({ tags }) => tags.map(({ slug }) => slug)));

  return [
    { lastModified: newest(posts.map((post) => post.updatedAt)), url: "https://blog.eslee.io" },
    ...posts.map((post) => ({
      lastModified: new Date(post.updatedAt),
      url: `https://blog.eslee.io/blog/${post.slug}`,
    })),
    ...[...tagSlugs].map((slug) => ({
      lastModified: newest(
        posts.filter(({ tags }) => tags.some((tag) => tag.slug === slug)).map((p) => p.updatedAt),
      ),
      url: `https://blog.eslee.io/tags/${slug}`,
    })),
  ];
}

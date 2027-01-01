/** Where to go after signing in. Only a path on this site counts, never another address. */
export function safeNext(next: string | string[] | undefined): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/app";
  const base = "https://even.invalid";
  try {
    const url = new URL(next, base);
    const path = url.pathname + url.search;
    // "/.//evil.example" is a path here, but a browser reads the "//evil.example" left of it as a site.
    return url.origin === base && !path.startsWith("//") ? path : "/app";
  } catch {
    return "/app";
  }
}

/** Where to go after signing in. Only a path on this site counts, never another address. */
export function safeNext(next: string | string[] | undefined): string {
  if (typeof next !== "string" || !next.startsWith("/")) return "/app";
  const base = "https://even.invalid";
  try {
    const url = new URL(next, base);
    return url.origin === base ? url.pathname + url.search : "/app";
  } catch {
    return "/app";
  }
}

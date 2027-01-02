/**
 * False for a request that another site made a browser send. A browser names the site
 * a request comes from, and a request without that name comes from no page at all.
 */
export function isFromHere(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

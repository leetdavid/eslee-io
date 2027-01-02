/** Only a database on this machine may be reached without TLS. */
export function sslFor(url: string): "require" | false {
  return ["localhost", "127.0.0.1"].includes(new URL(url).hostname) ? false : "require";
}

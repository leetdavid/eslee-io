import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/next-path";

describe("safeNext", () => {
  it("keeps a path on this site", () => {
    expect(safeNext("/join/abc")).toBe("/join/abc");
    expect(safeNext("/app/1/add?x=1")).toBe("/app/1/add?x=1");
  });

  it.each([
    "//evil.example",
    "/\\evil.example",
    "/.//evil.example",
    "/%2e//evil.example",
    "/a/..//evil.example",
    "/.\\\\evil.example",
    "/\t/evil.example",
    "https://evil.example",
    "javascript:1",
    "",
    "app",
  ])("never leaves it for %s", (next) => {
    expect(safeNext(next)).toBe("/app");
  });

  it("goes home without one", () => {
    expect(safeNext(undefined)).toBe("/app");
    expect(safeNext(["/a", "/b"])).toBe("/app");
  });
});

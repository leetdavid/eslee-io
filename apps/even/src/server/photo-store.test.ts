import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bucketStore, type PhotoStore } from "@/server/photo-store";

type Seen = { method?: string; headers: IncomingHttpHeaders };

/** A stand-in for the bucket, which answers as S3 does and keeps what each request looked like. */
const files = new Map<string, Buffer>();
const seen = new Map<string, Seen>();
const server = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    const name = request.url ?? "";
    seen.set(`${request.method} ${name}`, { method: request.method, headers: request.headers });
    const answer = (status: number, body?: Buffer | string) => response.writeHead(status).end(body);
    if (name.includes("broken")) return answer(500, "<Error><Code>InternalError</Code></Error>");
    // A bucket that takes the request and says nothing.
    if (name.includes("silent")) return;
    if (request.method === "PUT") {
      // A real bucket refuses a file that arrives in pieces, with no length.
      if (!request.headers["content-length"]) return answer(411);
      files.set(name, Buffer.concat(chunks));
      return answer(200);
    }
    if (request.method === "DELETE") {
      files.delete(name);
      return answer(204);
    }
    const file = files.get(name);
    return file ? answer(200, file) : answer(404, "<Error><Code>NoSuchKey</Code></Error>");
  });
});

let store: PhotoStore;
/** The addresses the store asked for, before this test sent them to the stand-in. */
const asked: unknown[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const send = globalThis.fetch;
  vi.stubGlobal("fetch", (input: unknown, init?: RequestInit) => {
    asked.push(input);
    return send(String(input).replace("even-photos.bucket.test", "127.0.0.1"), init);
  });
  store = bucketStore({
    endpoint: `http://bucket.test:${port}`,
    name: "even-photos",
    accessKeyId: "key-id",
    secretAccessKey: "secret",
    region: "auto",
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
  server.close();
});

const bytes = (size: number) => new Uint8Array(size).fill(7);
const read = async (file: BodyInit | null) =>
  file && new Uint8Array(await new Response(file).arrayBuffer());

describe("the photo bucket", () => {
  it("sends a file whole, signed, to the bucket's own host", async () => {
    await store.put("a-photo", bytes(300_000));
    const { port } = server.address() as AddressInfo;
    // The address and not a request object, which would leave in pieces.
    expect(asked.at(-1)).toBe(`http://even-photos.bucket.test:${port}/a-photo`);
    const put = seen.get("PUT /a-photo")?.headers;
    expect(put?.["content-length"]).toBe("300000");
    expect(put?.["transfer-encoding"]).toBeUndefined();
    expect(put?.["content-type"]).toBe("image/jpeg");
    expect(put?.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=key-id\/\d{8}\/auto\/s3\//);
    expect(put?.["x-amz-content-sha256"]).toBe("UNSIGNED-PAYLOAD");
    expect(await read(await store.get("a-photo"))).toEqual(bytes(300_000));
    expect(seen.get("GET /a-photo")?.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 /);
  });

  it("has nothing under a name with no file, and deletes such a name without complaint", async () => {
    expect(await store.get("no-photo")).toBeNull();
    await store.delete("no-photo");
    await store.put("a-tile", bytes(10));
    await store.delete("a-tile");
    expect(await store.get("a-tile")).toBeNull();
    expect(seen.get("DELETE /a-tile")?.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 /);
  });

  it("fails when the bucket fails", async () => {
    await expect(store.put("broken", bytes(10))).rejects.toThrow(
      "The photo bucket answered 500 to PUT",
    );
    await expect(store.get("broken")).rejects.toThrow("The photo bucket answered 500 to GET");
    await expect(store.delete("broken")).rejects.toThrow("The photo bucket answered 500 to DELETE");
  });

  it("waits 10 seconds for a bucket that says nothing, and 30 for a file on its way up", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const calls = {
      GET: () => store.get("silent"),
      DELETE: () => store.delete("silent"),
      PUT: () => store.put("silent", bytes(10)),
    };
    for (const [method, call] of Object.entries(calls)) {
      let problem: unknown;
      call().catch((error: unknown) => {
        problem = error;
      });
      await vi.waitFor(() => expect(seen.has(`${method} /silent`)).toBe(true));
      await vi.advanceTimersByTimeAsync(method === "PUT" ? 29_000 : 9_000);
      expect(problem).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1_000);
      await vi.waitFor(() =>
        expect(problem).toEqual(new Error(`The photo bucket did not answer ${method} in time`)),
      );
    }
    vi.useRealTimers();
  });
});

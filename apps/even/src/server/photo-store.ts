import "server-only";

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AwsClient } from "aws4fetch";

/** The bytes of one file, in memory of their own, which is what a response can send. */
export type Bytes = Uint8Array<ArrayBuffer>;

/** Where the files of photos are kept, each a JPEG. The database knows which files there are. */
export type PhotoStore = {
  put(name: string, bytes: Bytes): Promise<void>;
  /** Null when there is no such file. */
  get(name: string): Promise<BodyInit | null>;
  /** A name with no file is not an error. */
  delete(name: string): Promise<void>;
};

/** How long the bucket has to answer, in milliseconds. A file on its way up takes the longest. */
const ANSWER_TIME = { GET: 10_000, DELETE: 10_000, PUT: 30_000 };

type Bucket = {
  endpoint: string;
  name: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
};

/** A private bucket that speaks S3, which is what Railway has. */
export function bucketStore(bucket: Bucket): PhotoStore {
  const client = new AwsClient({ ...bucket, service: "s3" });
  // Railway puts the bucket's name in front of the endpoint's host.
  const address = (name: string) => {
    const url = new URL(bucket.endpoint);
    url.hostname = `${bucket.name}.${url.hostname}`;
    url.pathname = `/${name}`;
    return url.href;
  };
  async function send(method: "GET" | "PUT" | "DELETE", name: string, body?: Bytes) {
    // Only the address and the headers are signed, and the bytes go as they are. A request
    // built around them would leave in pieces with no length, which a bucket refuses.
    const headers = body && { "content-type": "image/jpeg" };
    const signed = await client.sign(address(name), { method, headers });
    // A bucket that says nothing must not keep an expense waiting. The limit ends when the
    // answer starts: a photo on its way to a slow phone takes as long as it takes.
    const limit = new AbortController();
    const late = new Error(`The photo bucket did not answer ${method} in time`);
    const timer = setTimeout(() => limit.abort(late), ANSWER_TIME[method]);
    const response = await fetch(signed.url, {
      method,
      headers: signed.headers,
      body,
      cache: "no-store",
      signal: limit.signal,
    }).finally(() => clearTimeout(timer));
    const isMissing = response.status === 404 && method !== "PUT";
    if (!response.ok && !isMissing)
      throw new Error(`The photo bucket answered ${response.status} to ${method}`);
    return response;
  }
  return {
    async put(name, bytes) {
      await send("PUT", name, bytes);
    },
    async get(name) {
      const response = await send("GET", name);
      if (response.ok) return response.body;
      await response.body?.cancel();
      return null;
    },
    async delete(name) {
      await (await send("DELETE", name)).body?.cancel();
    },
  };
}

/** A directory on this computer, for development. */
function diskStore(directory: string): PhotoStore {
  return {
    async put(name, bytes) {
      await mkdir(directory, { recursive: true });
      await writeFile(join(directory, name), bytes);
    },
    get: (name) => readFile(join(directory, name)).catch(() => null),
    delete: (name) => rm(join(directory, name), { force: true }),
  };
}

const shared = globalThis as typeof globalThis & { evenPhotos?: PhotoStore | null };

/**
 * The bucket when its four settings are there. Without them, development keeps photos
 * in `.photos`, and production has no photos at all: nothing on a screen mentions them.
 */
export function photoStore(): PhotoStore | null {
  if (shared.evenPhotos !== undefined) return shared.evenPhotos;
  const {
    EVEN_BUCKET_ENDPOINT: endpoint,
    EVEN_BUCKET_NAME: name,
    EVEN_BUCKET_ACCESS_KEY_ID: accessKeyId,
    EVEN_BUCKET_SECRET_ACCESS_KEY: secretAccessKey,
    EVEN_BUCKET_REGION: region = "auto",
  } = process.env;
  if (endpoint && name && accessKeyId && secretAccessKey)
    shared.evenPhotos = bucketStore({ endpoint, name, accessKeyId, secretAccessKey, region });
  else
    shared.evenPhotos =
      process.env.NODE_ENV === "production" ? null : diskStore(join(process.cwd(), ".photos"));
  return shared.evenPhotos;
}

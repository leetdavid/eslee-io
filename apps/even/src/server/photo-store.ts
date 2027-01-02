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
  delete(names: string[]): Promise<void>;
};

type Bucket = {
  endpoint: string;
  name: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
};

/** A private bucket that speaks S3, which is what Railway has. */
function bucketStore(bucket: Bucket): PhotoStore {
  const client = new AwsClient({ ...bucket, service: "s3", retries: 2 });
  // Railway puts the bucket's name in front of the endpoint's host.
  const address = (name: string) => {
    const url = new URL(bucket.endpoint);
    url.hostname = `${bucket.name}.${url.hostname}`;
    url.pathname = `/${name}`;
    return url.href;
  };
  async function send(name: string, init: RequestInit = {}) {
    const response = await client.fetch(address(name), init);
    const isMissing = response.status === 404 && init.method !== "PUT";
    if (!response.ok && !isMissing)
      throw new Error(`The photo bucket answered ${response.status} to ${init.method ?? "GET"}`);
    return response;
  }
  return {
    async put(name, bytes) {
      const headers = { "content-type": "image/jpeg" };
      await send(name, { method: "PUT", headers, body: bytes });
    },
    async get(name) {
      const response = await send(name);
      if (response.ok) return response.body;
      await response.body?.cancel();
      return null;
    },
    async delete(names) {
      await Promise.all(names.map((name) => send(name, { method: "DELETE" })));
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
    async delete(names) {
      await Promise.all(names.map((name) => rm(join(directory, name), { force: true })));
    },
  };
}

/** Kept in memory, for tests. `files` is what is in it. */
export function memoryStore(): PhotoStore & { files: Map<string, Bytes> } {
  const files = new Map<string, Bytes>();
  return {
    files,
    async put(name, bytes) {
      files.set(name, bytes);
    },
    get: async (name) => files.get(name) ?? null,
    async delete(names) {
      for (const name of names) files.delete(name);
    },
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

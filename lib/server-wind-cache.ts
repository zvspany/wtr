import { ByteLruCache } from "@/lib/byte-lru-cache";
import { InvalidRequestError } from "@/lib/request-validation";
import { assertWindGrid, MAX_WIND_FIELD_BYTES } from "@/lib/wind-request-validation";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzip, gunzip } from "node:zlib";
import { promisify } from "node:util";
import type { EncodedWindField } from "@/types/weather-map";

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);
const MEMORY_CACHE_LIMIT = 192;
const DISK_CACHE_LIMIT = 512;
const DISK_CACHE_BYTES = 128 * 1024 * 1024;
const FRESH_TTL_MS = 6 * 60 * 60 * 1000;
const STALE_TTL_MS = 48 * 60 * 60 * 1000;

const memoryCache = new ByteLruCache<{ value: EncodedWindField; expiresAt: number }>(
  32 * 1024 * 1024,
  (entry) => JSON.stringify(entry.value).length * 2,
  MEMORY_CACHE_LIMIT,
);
const inFlight = new Map<string, Promise<EncodedWindField>>();
let diskWriteQueue = Promise.resolve();

function getCacheDirectory() {
  const configuredPath = process.env.WTR_WIND_CACHE_PATH?.trim();
  if (configuredPath) return path.resolve(/*turbopackIgnore: true*/ configuredPath);
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "wind-cache");
}

function getCacheFile(key: string) {
  const digest = createHash("sha256").update(key).digest("hex");
  return path.join(/*turbopackIgnore: true*/ getCacheDirectory(), `${digest}.json.gz`);
}

function remember(key: string, value: EncodedWindField) {
  memoryCache.delete(key);
  memoryCache.set(key, { value, expiresAt: Date.now() + FRESH_TTL_MS });
}

async function readDiskEntry(key: string, maximumAge: number) {
  const file = getCacheFile(key);
  try {
    const details = await stat(/*turbopackIgnore: true*/ file);
    if (details.size > MAX_WIND_FIELD_BYTES || Date.now() - details.mtimeMs > maximumAge) return null;
    const payload = JSON.parse(
      (
        await gunzipAsync(await readFile(/*turbopackIgnore: true*/ file), { maxOutputLength: MAX_WIND_FIELD_BYTES })
      ).toString("utf8"),
    ) as EncodedWindField;
    assertWindGrid(payload.cols, payload.rows);
    const encodedLength = Math.ceil((payload.cols * payload.rows * 2) / 3) * 4;
    return payload.layer === "wind" &&
      typeof payload.u === "string" &&
      typeof payload.v === "string" &&
      payload.u.length === encodedLength &&
      payload.v.length === encodedLength
      ? payload
      : null;
  } catch {
    return null;
  }
}

async function cleanupDiskCache() {
  const directory = getCacheDirectory();
  try {
    const entries = await readdir(/*turbopackIgnore: true*/ directory, { withFileTypes: true });
    const files = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json.gz"))
        .map(async (entry) => {
          const file = path.join(/*turbopackIgnore: true*/ directory, entry.name);
          const details = await stat(/*turbopackIgnore: true*/ file);
          return { file, modifiedAt: details.mtimeMs, bytes: details.size };
        }),
    );
    let bytes = 0;
    let count = 0;
    const removed = files
      .sort((left, right) => right.modifiedAt - left.modifiedAt)
      .filter((entry) => {
        if (Date.now() - entry.modifiedAt > STALE_TTL_MS || entry.bytes > MAX_WIND_FIELD_BYTES) return true;
        bytes += entry.bytes;
        count += 1;
        return count > DISK_CACHE_LIMIT || bytes > DISK_CACHE_BYTES;
      });
    await Promise.allSettled(removed.map((entry) => unlink(/*turbopackIgnore: true*/ entry.file)));
  } catch {
    // The cache is optional; read-only and ephemeral deployments can skip cleanup.
  }
}

async function writeDiskEntry(key: string, value: EncodedWindField) {
  try {
    await mkdir(/*turbopackIgnore: true*/ getCacheDirectory(), { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ getCacheFile(key), await gzipAsync(JSON.stringify(value), { level: 6 }));
    await cleanupDiskCache();
  } catch {
    // Memory and HTTP caches remain available when the filesystem is read-only.
  }
}

export async function getCachedWindField(key: string, loader: () => Promise<EncodedWindField>) {
  const memoryEntry = memoryCache.get(key);
  if (memoryEntry && memoryEntry.expiresAt > Date.now()) return memoryEntry.value;

  const existingRequest = inFlight.get(key);
  if (existingRequest) return existingRequest;

  if (inFlight.size >= 8) throw new InvalidRequestError("Wind service is busy. Retry shortly.", 503);
  const request = (async () => {
    const freshDiskEntry = await readDiskEntry(key, FRESH_TTL_MS);
    if (freshDiskEntry) {
      remember(key, freshDiskEntry);
      return freshDiskEntry;
    }

    try {
      const value = await loader();
      assertWindGrid(value.cols, value.rows);
      if (Buffer.byteLength(JSON.stringify(value)) > MAX_WIND_FIELD_BYTES)
        throw new Error("Wind field exceeds cache byte limit.");
      remember(key, value);
      diskWriteQueue = diskWriteQueue.then(() => writeDiskEntry(key, value));
      await diskWriteQueue;
      return value;
    } catch (error) {
      const staleDiskEntry = await readDiskEntry(key, STALE_TTL_MS);
      if (staleDiskEntry) {
        remember(key, staleDiskEntry);
        return staleDiskEntry;
      }
      throw error;
    }
  })();

  inFlight.set(key, request);
  try {
    return await request;
  } finally {
    inFlight.delete(key);
  }
}

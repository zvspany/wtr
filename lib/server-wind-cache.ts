import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzip, gunzip } from "node:zlib";
import { promisify } from "node:util";
import type { EncodedWindField } from "@/types/weather-map";

const gzipAsync = promisify(gzip);
const gunzipAsync = promisify(gunzip);
const MEMORY_CACHE_LIMIT = 192;
const DISK_CACHE_LIMIT = 1_536;
const FRESH_TTL_MS = 6 * 60 * 60 * 1000;
const STALE_TTL_MS = 48 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

const memoryCache = new Map<string, { value: EncodedWindField; expiresAt: number }>();
const inFlight = new Map<string, Promise<EncodedWindField>>();
let lastCleanupAt = 0;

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
  while (memoryCache.size > MEMORY_CACHE_LIMIT) memoryCache.delete(memoryCache.keys().next().value!);
}

async function readDiskEntry(key: string, maximumAge: number) {
  const file = getCacheFile(key);
  try {
    const details = await stat(/*turbopackIgnore: true*/ file);
    if (Date.now() - details.mtimeMs > maximumAge) return null;
    const payload = JSON.parse(
      (await gunzipAsync(await readFile(/*turbopackIgnore: true*/ file))).toString("utf8"),
    ) as EncodedWindField;
    return payload.layer === "wind" ? payload : null;
  } catch {
    return null;
  }
}

async function cleanupDiskCache() {
  if (Date.now() - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = Date.now();
  const directory = getCacheDirectory();
  try {
    const entries = await readdir(/*turbopackIgnore: true*/ directory, { withFileTypes: true });
    const files = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(".json.gz"))
        .map(async (entry) => {
          const file = path.join(/*turbopackIgnore: true*/ directory, entry.name);
          return { file, modifiedAt: (await stat(/*turbopackIgnore: true*/ file)).mtimeMs };
        }),
    );
    const expired = files.filter((entry) => Date.now() - entry.modifiedAt > STALE_TTL_MS);
    const excess = files
      .filter((entry) => !expired.includes(entry))
      .sort((left, right) => right.modifiedAt - left.modifiedAt)
      .slice(DISK_CACHE_LIMIT);
    await Promise.allSettled([...expired, ...excess].map((entry) => unlink(/*turbopackIgnore: true*/ entry.file)));
  } catch {
    // The cache is optional; read-only and ephemeral deployments can skip cleanup.
  }
}

async function writeDiskEntry(key: string, value: EncodedWindField) {
  try {
    await mkdir(/*turbopackIgnore: true*/ getCacheDirectory(), { recursive: true });
    await writeFile(/*turbopackIgnore: true*/ getCacheFile(key), await gzipAsync(JSON.stringify(value), { level: 6 }));
    void cleanupDiskCache();
  } catch {
    // Memory and HTTP caches remain available when the filesystem is read-only.
  }
}

export async function getCachedWindField(key: string, loader: () => Promise<EncodedWindField>) {
  const memoryEntry = memoryCache.get(key);
  if (memoryEntry && memoryEntry.expiresAt > Date.now()) return memoryEntry.value;

  const existingRequest = inFlight.get(key);
  if (existingRequest) return existingRequest;

  const request = (async () => {
    const freshDiskEntry = await readDiskEntry(key, FRESH_TTL_MS);
    if (freshDiskEntry) {
      remember(key, freshDiskEntry);
      return freshDiskEntry;
    }

    try {
      const value = await loader();
      remember(key, value);
      await writeDiskEntry(key, value);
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

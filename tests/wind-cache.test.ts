import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EncodedWindField } from "@/types/weather-map";
const field: EncodedWindField = {
  layer: "wind",
  model: "gfs",
  modelName: "GFS",
  timestamp: "2026-09-10T00:00:00.000Z",
  runTimestamp: "2026-09-10T00:00:00.000Z",
  bounds: [
    [50, 20],
    [51, 21],
  ],
  cols: 2,
  rows: 2,
  deltaX: 1,
  deltaY: -1,
  encoding: "int16-base64",
  scale: 0.01,
  noDataValue: -32768,
  u: Buffer.alloc(8).toString("base64"),
  v: Buffer.alloc(8).toString("base64"),
  minimumSpeed: 0,
  maximumSpeed: 0,
  source: { name: "NOAA", url: "https://www.noaa.gov/" },
};
let directory: string;
beforeEach(async () => {
  vi.resetModules();
  directory = await mkdtemp(path.join(tmpdir(), "wtr-wind-test-"));
  vi.stubEnv("WTR_WIND_CACHE_PATH", directory);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});
describe("wind cache resource isolation", () => {
  it("coalesces identical loads and serves disk entries after a memory restart", async () => {
    let { getCachedWindField } = await import("@/lib/server-wind-cache");
    const loader = vi.fn().mockResolvedValue(field);
    await Promise.all([getCachedWindField("field", loader), getCachedWindField("field", loader)]);
    expect(loader).toHaveBeenCalledTimes(1);
    vi.resetModules();
    ({ getCachedWindField } = await import("@/lib/server-wind-cache"));
    await getCachedWindField("field", loader);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it("rejects an oversized generated field", async () => {
    const { getCachedWindField } = await import("@/lib/server-wind-cache");
    await expect(getCachedWindField("huge", async () => ({ ...field, cols: 1000, rows: 1000 }))).rejects.toThrow(
      "point limit",
    );
  });
  it("bounds decompression of a poisoned cache entry and refetches", async () => {
    const file = createHash("sha256").update("bomb").digest("hex") + ".json.gz";
    await writeFile(path.join(directory, file), gzipSync(" ".repeat(600_000)));
    const { getCachedWindField } = await import("@/lib/server-wind-cache");
    const loader = vi.fn().mockResolvedValue(field);
    expect(await getCachedWindField("bomb", loader)).toEqual(field);
    expect(loader).toHaveBeenCalledTimes(1);
  });
  it("caps concurrent distinct requests and releases slots after failure", async () => {
    const { getCachedWindField } = await import("@/lib/server-wind-cache");
    let reject!: (error: Error) => void;
    const blocked = new Promise<EncodedWindField>((_, fail) => {
      reject = fail;
    });
    const loader = vi.fn(() => blocked);
    const pending = Array.from({ length: 8 }, (_, index) => getCachedWindField(String(index), loader));
    const settled = Promise.allSettled(pending);
    await expect(getCachedWindField("excess", loader)).rejects.toMatchObject({ status: 503 });
    await vi.waitFor(() => expect(loader).toHaveBeenCalledTimes(8));
    reject(new Error("upstream failed"));
    await settled;
    expect(await getCachedWindField("recovered", async () => field)).toEqual(field);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/map/radar/image/route";

const source = "https://res4.imgw.pl/products/radars/img/pl/sri/900-watermark/epsg-3857/2026091014450000.png";
const request = (url = source) => new Request(`http://localhost/api/map/radar/image?${new URLSearchParams({ url })}`);
function png() {
  const image = Buffer.alloc(24);
  image.set([137, 80, 78, 71, 13, 10, 26, 10]);
  image.write("IHDR", 12);
  image.writeUInt32BE(906, 16);
  image.writeUInt32BE(894, 20);
  return image;
}
afterEach(() => vi.unstubAllGlobals());

describe("SRI image proxy", () => {
  it.each([
    "",
    "https://example.com/image.png",
    source.replace("res4.imgw.pl", "res4.imgw.pl.example.com"),
    source.replace("https:", "http:"),
    source.replace("res4", "user@res4"),
    source.replace(".pl/", ".pl:8443/"),
    source.replace("/sri/", "/cmax/"),
    source.replace("epsg-3857", "epsg-4326"),
    `${source}?redirect=1`,
    `${source}#fragment`,
    source.replace("2026091014450000.png", "..%2Fsecret.png"),
  ])("rejects unapproved source %s without making a request", async (url) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await GET(request(url))).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("serves a bounded PNG with short caching and disables redirects", async () => {
    const image = png();
    const fetch = vi.fn().mockResolvedValue(new Response(image, { headers: { "content-type": "image/png" } }));
    vi.stubGlobal("fetch", fetch);
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("max-age=300");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(image);
    expect(fetch).toHaveBeenCalledWith(
      new URL(source),
      expect.objectContaining({ redirect: "error", cache: "no-store", signal: expect.any(AbortSignal) }),
    );
  });

  it("normalizes network errors and timeouts to a controlled response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    const response = await GET(request());
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "IMGW radar image is unavailable." });
  });

  it.each(["html", "invalid-png", "oversized", "dimensions", "upstream-error"])(
    "rejects %s responses",
    async (kind) => {
      const body =
        kind === "oversized" ? Buffer.alloc(3 * 1024 * 1024 + 1) : kind === "invalid-png" ? Buffer.alloc(24) : png();
      if (kind === "dimensions") body.writeUInt32BE(10000, 16);
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(body, {
            status: kind === "upstream-error" ? 404 : 200,
            headers: { "content-type": kind === "html" ? "text/html" : "image/png" },
          }),
        ),
      );
      expect((await GET(request())).status).toBe(502);
    },
  );
});

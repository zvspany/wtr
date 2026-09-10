import { NextResponse } from "next/server";
import { getSriImageUrl } from "@/lib/radar-image";

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

export async function GET(request: Request) {
  const url = getSriImageUrl(new URL(request.url).searchParams.get("url"));
  if (!url) return NextResponse.json({ error: "Unsupported SRI image." }, { status: 400 });
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
      headers: { Accept: "image/png" },
    });
    if (!response.ok || !response.body || response.headers.get("content-type")?.split(";")[0] !== "image/png") {
      await response.body?.cancel();
      throw new Error("Invalid radar image response.");
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_IMAGE_BYTES) throw new Error("Radar image is too large.");
        chunks.push(value);
      }
    } finally {
      await reader.cancel();
    }
    const image = Buffer.concat(chunks);
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    if (
      image.length < 24 ||
      signature.some((byte, index) => image[index] !== byte) ||
      image.toString("ascii", 12, 16) !== "IHDR" ||
      image.readUInt32BE(16) < 1 ||
      image.readUInt32BE(16) > 2048 ||
      image.readUInt32BE(20) < 1 ||
      image.readUInt32BE(20) > 2048
    )
      throw new Error("Invalid PNG image.");
    return new Response(image, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=300, s-maxage=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "IMGW radar image is unavailable." }, { status: 502 });
  }
}

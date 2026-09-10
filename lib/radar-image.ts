/** Only the native SRI image variant whose projection and palette we analyse. */
export function getSriImageUrl(value: string | null): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !/^res\d+\.imgw\.pl$/.test(url.hostname) ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/products\/radars\/img\/pl\/sri\/900-watermark\/epsg-3857\/\d{16}\.png$/.test(url.pathname)
    )
      return null;
    return url;
  } catch {
    return null;
  }
}

export async function fetchSriImagePixels(imageUrl: string, signal?: AbortSignal): Promise<ImageData> {
  if (!getSriImageUrl(imageUrl)) throw new Error("Unsupported SRI image.");
  const response = await fetch(`/api/map/radar/image?${new URLSearchParams({ url: imageUrl })}`, { signal });
  if (!response.ok) throw new Error("Unable to load the radar image.");
  const bitmap = await createImageBitmap(await response.blob());
  try {
    signal?.throwIfAborted();
    if (bitmap.width > 2048 || bitmap.height > 2048) throw new Error("Radar image is too large.");
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Unable to read the radar image.");
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
}

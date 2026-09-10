export class InvalidRequestError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
  ) {
    super(message);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Count streamed bytes too: Content-Length is optional and cannot be trusted.
export async function readLimitedJson(request: Request, maximumBytes = 16_384): Promise<Record<string, unknown>> {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maximumBytes)) {
    throw new InvalidRequestError("Request body is too large.", 413);
  }
  if (!request.body) throw new InvalidRequestError("Expected a JSON object.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const deadline = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 5_000);
  let complete = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        complete = true;
        break;
      }
      size += value.byteLength;
      if (size > maximumBytes) throw new InvalidRequestError("Request body is too large.", 413);
      chunks.push(value);
    }
    if (timedOut) throw new InvalidRequestError("Request body timed out.", 408);
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!isRecord(body)) throw new InvalidRequestError("Expected a JSON object.");
    return body;
  } catch (error) {
    if (error instanceof InvalidRequestError) throw error;
    throw new InvalidRequestError("Invalid JSON body.");
  } finally {
    clearTimeout(deadline);
    if (!complete) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function readLimitedBytes(response: Response, maximumBytes: number) {
  if (Number(response.headers.get("content-length")) > maximumBytes) {
    void response.body?.cancel().catch(() => {});
    throw new Error("Upstream response exceeds byte limit.");
  }
  if (!response.body) throw new Error("Empty upstream response.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks);
      size += value.byteLength;
      if (size > maximumBytes) throw new Error("Upstream response exceeds byte limit.");
      chunks.push(value);
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

import { ATLAS_TIMING_NAMES, MAX_ATLAS_TIMING_MS, type AtlasTiming } from "@/lib/atlas-performance";

const MAX_BODY_BYTES = 512;

function parseTiming(input: unknown): AtlasTiming | null {
  if (input === null || typeof input !== "object") return null;
  const { name, durationMs, viewport } = input as Partial<AtlasTiming>;
  if (
    name === undefined || !ATLAS_TIMING_NAMES.includes(name) ||
    typeof durationMs !== "number" || !Number.isInteger(durationMs) ||
    durationMs < 0 || durationMs > MAX_ATLAS_TIMING_MS ||
    (viewport !== "compact" && viewport !== "wide")
  ) return null;
  return { name, durationMs, viewport };
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  // Next can construct request.url from the listener hostname when the browser used a different host.
  const origin = `${url.protocol}//${request.headers.get("host") ?? url.host}`;
  if (request.headers.get("origin") !== origin) {
    return new Response(null, { status: 403 });
  }
  if (request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1") {
    return new Response(null, { status: 204 });
  }
  if (request.headers.get("content-type")?.split(";", 1)[0] !== "application/json") {
    return new Response(null, { status: 415 });
  }

  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });

  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  let input: unknown;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }
      body += decoder.decode(value, { stream: true });
    }
    input = JSON.parse(body + decoder.decode());
  } catch {
    return new Response(null, { status: 400 });
  } finally {
    reader.releaseLock();
  }

  if (!Array.isArray(input) || input.length === 0 || input.length > ATLAS_TIMING_NAMES.length) {
    return new Response(null, { status: 400 });
  }
  const timings = input.map(parseTiming);
  if (timings.some((timing) => timing === null)) return new Response(null, { status: 400 });

  console.info(JSON.stringify({ event: "atlas_performance", timings }));
  return new Response(null, { status: 204 });
}

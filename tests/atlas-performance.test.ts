import { expect, spyOn, test } from "bun:test";
import { POST } from "../app/api/atlas-performance/route";

const origin = "https://atlas.example.com";
const timing = { name: "atlas.map_ready", durationMs: 3400, viewport: "compact" };

function makeRequest(body: string, headers: Record<string, string> = {}) {
  return new Request(`${origin}/api/atlas-performance`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...headers },
    body,
  });
}

test("logs only the timing fields from an accepted report", async () => {
  const log = spyOn(console, "info").mockImplementation(() => {});
  try {
    const response = await POST(new Request("http://localhost:4321/api/atlas-performance", {
      method: "POST",
      headers: { host: "127.0.0.1:4321", origin: "http://127.0.0.1:4321", "content-type": "application/json" },
      body: JSON.stringify([{ ...timing, url: "/?site=001" }]),
    }));
    expect(response.status).toBe(204);
    expect(log.mock.calls).toEqual([[JSON.stringify({ event: "atlas_performance", timings: [timing] })]]);
  } finally {
    log.mockRestore();
  }
});

test("drops opted-out reports and rejects cross-origin and oversized requests", async () => {
  const log = spyOn(console, "info").mockImplementation(() => {});
  try {
    const body = JSON.stringify([timing]);
    expect((await POST(makeRequest(body, { "sec-gpc": "1" }))).status).toBe(204);
    expect((await POST(makeRequest(body, { origin: "https://other.example.com" }))).status).toBe(403);
    expect((await POST(makeRequest("x".repeat(513)))).status).toBe(413);
    expect((await POST(makeRequest(JSON.stringify([{ ...timing, durationMs: -1 }])))).status).toBe(400);
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

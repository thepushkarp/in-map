import { isDesktopWidth } from "./camera";

export const ATLAS_TIMING_NAMES = [
  "atlas.map_ready",
  "atlas.site_panel_open",
  "atlas.site_panel_deep_link",
] as const;

export type AtlasTimingName = (typeof ATLAS_TIMING_NAMES)[number];

export type AtlasTiming = {
  name: AtlasTimingName;
  durationMs: number;
  viewport: "compact" | "wide";
};

export const MAX_ATLAS_TIMING_MS = 120_000;

const measured = new Set<AtlasTimingName>();
const pending: AtlasTiming[] = [];
let flushTimer: number | undefined;

function flushTimings() {
  window.clearTimeout(flushTimer);
  flushTimer = undefined;
  document.removeEventListener("visibilitychange", onVisibilityChange);

  void fetch("/api/atlas-performance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pending.splice(0)),
    keepalive: true,
    credentials: "omit",
    referrerPolicy: "no-referrer",
    priority: "low",
  }).then((response) => {
    if (!response.ok) console.debug("[atlas] timing report rejected", response.status);
  }).catch((error: unknown) => {
    console.debug("[atlas] timing report unavailable", error);
  });
}

function onVisibilityChange() {
  if (document.visibilityState === "hidden") flushTimings();
}

/** The second frame runs after React's committed UI has had a chance to paint. */
export function afterAtlasPaint(callback: () => void) {
  let frame = window.requestAnimationFrame(() => {
    frame = window.requestAnimationFrame(callback);
  });
  return () => window.cancelAnimationFrame(frame);
}

export function measureAtlasTiming(name: AtlasTimingName, start = 0) {
  if (measured.has(name) || document.visibilityState !== "visible") return;
  measured.add(name);

  const durationMs = Math.round(performance.measure(name, { start }).duration);
  const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (privacy.globalPrivacyControl || privacy.doNotTrack === "1" || durationMs > MAX_ATLAS_TIMING_MS) return;

  pending.push({ name, durationMs, viewport: isDesktopWidth(window.innerWidth) ? "wide" : "compact" });
  // Nearby milestones share one report. Sending on hide also covers readers who leave before the timer.
  if (flushTimer === undefined) {
    document.addEventListener("visibilitychange", onVisibilityChange);
    flushTimer = window.setTimeout(flushTimings, 2000);
  }
}

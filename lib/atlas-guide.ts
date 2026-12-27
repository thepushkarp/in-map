export const ATLAS_GUIDE_SEEN_KEY = "gupta-atlas-guide-seen-v1";

export type AtlasGuideMode = "overview" | "tour";

export type TourTargetId = "search-filter" | "map-center" | "reign-timeline" | "bottom-tools";

export type GuideRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type TourStep = {
  id: TourTargetId;
  title: string;
  body: string;
  preferredSide: "top" | "bottom";
};

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "search-filter",
    title: "Search & site types",
    body: "Search for any monument, inscription, or ancient city, or open Site type to filter by architecture — temples, caves, stupas, monasteries, pillars, and more.",
    preferredSide: "bottom",
  },
  {
    id: "map-center",
    title: "Clusters, icons & 3D miniatures",
    body: "Select a numbered seal to zoom in. Select a monument to inspect its 3D miniature, then open View photos & history for photos, dates, and Brahmi inscriptions.",
    preferredSide: "bottom",
  },
  {
    id: "reign-timeline",
    title: "Reigns, boundaries & kingdoms",
    body: "Open Explore reigns (or use India at the peak of Gupta Empire on the left) to jump to Chandragupta II's peak, step through every ruler, and toggle Political boundaries or Contemporary kingdoms.",
    preferredSide: "top",
  },
  {
    id: "bottom-tools",
    title: "Layers, Random, 3D & Audio",
    body: "At the bottom left sit Layers, Random, 3D / 2D view, and Tunes before war (looping softly with a music toggle and volume slider; minimise any time). Use the top-right menu for Saved & recent, the Family tree, this Guide, and Credits.",
    preferredSide: "top",
  },
];

function resolveStorage(
  storage?: Pick<Storage, "getItem" | "setItem"> | null,
): Pick<Storage, "getItem" | "setItem"> | null {
  if (storage !== undefined) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function hasSeenAtlasGuide(storage?: Pick<Storage, "getItem"> | null): boolean {
  const store = storage !== undefined ? storage : resolveStorage();
  if (!store) return false;
  try {
    return store.getItem(ATLAS_GUIDE_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markAtlasGuideSeen(storage?: Pick<Storage, "setItem"> | null): void {
  const store = storage !== undefined ? storage : resolveStorage();
  if (!store) return;
  try {
    store.setItem(ATLAS_GUIDE_SEEN_KEY, "1");
  } catch {
    // Ignore storage quota or private-browsing exceptions.
  }
}

export function hasGuideBypassParam(search?: string): boolean {
  const raw =
    search !== undefined
      ? search
      : typeof window !== "undefined"
        ? window.location.search
        : "";
  if (!raw) return false;
  try {
    return new URLSearchParams(raw).get("guide") === "0";
  } catch {
    return false;
  }
}

export type AutoOpenGuideOptions = {
  introDone: boolean;
  hasInitialSite: boolean;
  hasSeen: boolean;
  hasBypassParam: boolean;
  hasSelectedSite: boolean;
  hasActiveOverlay: boolean;
};

export function shouldAutoOpenAtlasGuide(opts: AutoOpenGuideOptions): boolean {
  return (
    opts.introDone &&
    !opts.hasInitialSite &&
    !opts.hasSeen &&
    !opts.hasBypassParam &&
    !opts.hasSelectedSite &&
    !opts.hasActiveOverlay
  );
}

/**
 * Virtual spotlight box framing the Gupta heartland (clusters & icons) for Step 2 of the tour.
 */
export function computeVirtualMapCenterRect(viewport: {
  width: number;
  height: number;
}): GuideRect {
  const width = Math.min(440, Math.max(180, Math.round(viewport.width * 0.76)));
  const height = Math.min(220, Math.max(130, Math.round(viewport.height * 0.3)));
  const left = Math.round((viewport.width - width) / 2);
  const top = Math.round(viewport.height * 0.46 - height / 2);
  return { left, top, width, height };
}

const POPOVER_MARGIN_PX = 12;
const POPOVER_GAP_PX = 14;

/**
 * Places a tour callout card beside its highlighted target while guaranteeing it stays
 * strictly inside the viewport on both wide desktop and narrow mobile screens.
 */
export function computeTourPopoverPosition(
  target: GuideRect,
  card: { width: number; height: number },
  viewport: { width: number; height: number },
  preferredSide: "top" | "bottom",
): { left: number; top: number; placement: "top" | "bottom" } {
  const maxLeft = Math.max(POPOVER_MARGIN_PX, viewport.width - card.width - POPOVER_MARGIN_PX);
  const idealLeft = Math.round(target.left + target.width / 2 - card.width / 2);
  const left = Math.max(POPOVER_MARGIN_PX, Math.min(maxLeft, idealLeft));

  const belowTop = Math.round(target.top + target.height + POPOVER_GAP_PX);
  const aboveTop = Math.round(target.top - card.height - POPOVER_GAP_PX);
  const fitsBelow = belowTop + card.height <= viewport.height - POPOVER_MARGIN_PX;
  const fitsAbove = aboveTop >= POPOVER_MARGIN_PX;

  let placement: "top" | "bottom" = preferredSide;
  let rawTop = preferredSide === "bottom" ? belowTop : aboveTop;

  if (preferredSide === "bottom" && !fitsBelow && fitsAbove) {
    placement = "top";
    rawTop = aboveTop;
  } else if (preferredSide === "top" && !fitsAbove && fitsBelow) {
    placement = "bottom";
    rawTop = belowTop;
  }

  const maxTop = Math.max(POPOVER_MARGIN_PX, viewport.height - card.height - POPOVER_MARGIN_PX);
  const top = Math.max(POPOVER_MARGIN_PX, Math.min(maxTop, rawTop));

  return { left, top, placement };
}

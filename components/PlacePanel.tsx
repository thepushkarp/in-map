"use client";

import Image from "next/image";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { MotifCanvas } from "@/components/MotifCanvas";
import {
  hasDisclaimer,
  type CatalogueEntry,
  type SectionInfo,
  type SourceReference,
} from "@/lib/catalogue";
import { isDesktopWidth } from "@/lib/camera";
import { resolveMotif } from "@/lib/motifs";
import {
  DEFAULT_SHEET_PERCENT,
  MAX_SHEET_PERCENT,
  MIN_SHEET_PERCENT,
  clampDragSheetHeightPx,
  clampRestingSheetPercent,
  isFullScreenSheet,
  resolveSheetRelease,
  sheetHeightCss,
  shouldHideMapControls,
} from "@/lib/sheet";
import { categoryForEntry } from "@/lib/site-icons";
import PhotoLightbox, { type LightboxPhoto } from "./PhotoLightbox";
import SiteCategoryIcon from "./SiteCategoryIcon";
import styles from "./PlacePanel.module.css";

export type SheetMetrics = {
  /** Live CSS height value (`px` while dragging, `dvh` when resting, or `null` for default). */
  heightCss: string | null;
  /** True while the user is actively dragging the mobile sheet handle. */
  dragging: boolean;
  /** True when the sheet leaves too little room above it for the floating mobile map controls. */
  coversControls: boolean;
};

type Props = {
  /** The selected catalogue entry; the panel is closed when null. */
  entry: CatalogueEntry | null;
  /** Co-located entries at the same map coordinate (when > 1). */
  siblings: readonly CatalogueEntry[];
  /** Label for the shared complex when `siblings.length > 1`. */
  groupLabel: string | null;
  /** Zero-based position of `entry` in the live catalogue array. */
  currentIndex: number;
  /** Total number of entries in the live catalogue. */
  totalSites: number;
  sectionsById: ReadonlyMap<number, SectionInfo>;
  sourcesByCode: ReadonlyMap<string, SourceReference>;
  groupTabLabels: Readonly<Record<string, string>>;
  /** When true on entry change (e.g. rolling Visit a random site), keep keyboard focus on the trigger button. */
  preserveFocusRef?: MutableRefObject<boolean>;
  onSelectEntry: (id: string) => void;
  onPrevEntry: () => void;
  onNextEntry: () => void;
  onSheetMetricsChange?: (metrics: SheetMetrics) => void;
  onClose: () => void;
};

type DragState = {
  pointerId: number;
  startY: number;
  startHeightPx: number;
  viewportHeight: number;
  currentHeightPx: number;
  hasMoved: boolean;
  startedOnHandle: boolean;
};

const DRAG_ACTIVATION_PX = 4;
const KEYBOARD_RESIZE_STEP_PERCENT = 15;
const DESKTOP_AUTO_EXPAND_LIMIT = 4;
const LOTUS_PETAL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const ELLIPSIS_END_RE = /(?:\u2026|\.{3})$/;
const AWKWARD_REMAINDER_START_RE = /^(?:and|or|near|at|in|of|&)\b/i;

function subscribeDesktopMedia(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  if (typeof window.matchMedia === "function") {
    const mql = window.matchMedia("(min-width: 860px)");
    mql.addEventListener("change", onStoreChange);
    return () => mql.removeEventListener("change", onStoreChange);
  }
  window.addEventListener("resize", onStoreChange);
  return () => window.removeEventListener("resize", onStoreChange);
}

function getDesktopSnapshot(): boolean {
  return typeof window !== "undefined" ? isDesktopWidth(window.innerWidth) : false;
}

function getDesktopServerSnapshot(): boolean {
  return false;
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  const first = value.charAt(0);
  const upper = first.toUpperCase();
  return first === upper ? value : `${upper}${value.slice(1)}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripRepeatedLocationPrefix(name: string, groupLabel: string | null): string {
  const trimmedName = name.trim();
  const trimmedGroup = groupLabel?.trim() ?? "";
  if (!trimmedName || !trimmedGroup) return trimmedName;

  const prefixRe = new RegExp(`^${escapeRegExp(trimmedGroup)}(?:[\\s,:\\-\u2013\u2014]+)(.+)$`, "i");
  const match = prefixRe.exec(trimmedName);
  if (!match) return trimmedName;

  const remainder = match[1].trim();
  if (remainder.length < 3 || AWKWARD_REMAINDER_START_RE.test(remainder)) {
    return trimmedName;
  }
  return capitalizeFirst(remainder);
}

/**
 * Resolves a complete, readable label for a co-located complex entry without truncation or
 * ellipses. Honors non-truncated custom `groupTabLabels` (e.g. from Curator Studio) unless a
 * legacy label merely dropped a distinct sub-location prefix in a compound complex such as
 * "Badoh–Pathari & Chhapara".
 */
function formatComplexEntryLabel(
  entry: CatalogueEntry,
  groupLabel: string | null,
  groupTabLabels: Readonly<Record<string, string>>,
): string {
  const fullName = entry.name.trim();
  const derived = stripRepeatedLocationPrefix(fullName, groupLabel);
  const custom = groupTabLabels[entry.id]?.trim();

  if (custom && !ELLIPSIS_END_RE.test(custom)) {
    const lowerFull = fullName.toLowerCase();
    const lowerCustom = custom.toLowerCase();
    const isDroppedPrefixSuffix =
      lowerFull.length > lowerCustom.length &&
      lowerFull.endsWith(lowerCustom) &&
      derived.toLowerCase() !== lowerCustom;

    if (!isDroppedPrefixSuffix) {
      return custom;
    }
  }

  return derived || fullName || `Entry ${entry.id}`;
}

function formatComplexHeading(groupLabel: string | null): string {
  const trimmed = groupLabel?.trim();
  if (!trimmed) return "At this location";
  return /^at\s+/i.test(trimmed) ? trimmed : `At ${trimmed}`;
}

type DisclaimerTone = "error" | "questionable" | "minor";

function disclaimerTone(entry: CatalogueEntry): DisclaimerTone {
  const fc = entry.factCheck;
  if (fc.verdict === "error" || fc.errorCorrection) return "error";
  if (fc.verdict === "questionable" || fc.commissionNote) return "questionable";
  return "minor";
}

function disclaimerTitle(entry: CatalogueEntry, tone: DisclaimerTone): string {
  if (entry.factCheck.errorCorrection) return "Source disclaimer · fact-check correction";
  if (tone === "questionable") return "Source disclaimer · attribution & scope";
  return "Source disclaimer · minor caveat";
}

/** Restrained Gupta patralata (floral vine) & tiny 8-petal gold lotus rosette divider. */
function FolioLotusOrnament() {
  return (
    <div className={styles.inscriptionOrnament} aria-hidden="true">
      <svg className={styles.ornamentSvg} viewBox="0 0 180 18" width="164" height="16">
        <line x1="6" y1="9" x2="74" y2="9" stroke="var(--rule-strong)" strokeWidth="0.85" />
        <line x1="106" y1="9" x2="174" y2="9" stroke="var(--rule-strong)" strokeWidth="0.85" />
        {/* Restrained symmetrical floral-vine scrolls flanking the central rosette */}
        <path
          d="M52 9 C57 9 60 4.8 66 5.4 C70 5.8 72 7.8 74 9 C71.5 10.6 68.5 12.6 64 12.2 C60 11.8 57.5 9 52 9 Z"
          fill="none"
          stroke="var(--brass)"
          strokeWidth="0.85"
        />
        <path
          d="M128 9 C123 9 120 4.8 114 5.4 C110 5.8 108 7.8 106 9 C108.5 10.6 111.5 12.6 116 12.2 C120 11.8 122.5 9 128 9 Z"
          fill="none"
          stroke="var(--brass)"
          strokeWidth="0.85"
        />
        <circle cx="46" cy="9" r="1.2" fill="var(--vermilion-rule)" />
        <circle cx="134" cy="9" r="1.2" fill="var(--vermilion-rule)" />
        {/* Tiny 8-petal Gupta gold lotus / coin rosette */}
        <circle cx="90" cy="9" r="7.2" fill="var(--paper)" stroke="var(--brass)" strokeWidth="0.8" />
        <g>
          {LOTUS_PETAL_ANGLES.map((angle) => (
            <ellipse
              key={angle}
              cx="90"
              cy="4.7"
              rx="1.15"
              ry="2.2"
              fill="var(--gold-rosette)"
              transform={`rotate(${angle} 90 9)`}
            />
          ))}
        </g>
        <circle cx="90" cy="9" r="2.1" fill="var(--geru)" stroke="var(--paper)" strokeWidth="0.55" />
      </svg>
    </div>
  );
}

export default function PlacePanel({
  entry,
  siblings,
  groupLabel,
  currentIndex,
  totalSites,
  sectionsById,
  sourcesByCode,
  groupTabLabels,
  preserveFocusRef,
  onSelectEntry,
  onPrevEntry,
  onNextEntry,
  onSheetMetricsChange,
  onClose,
}: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousId = useRef(entry?.id ?? null);
  const dragRef = useRef<DragState | null>(null);

  // Keep rendering the last entry while the panel slides out, so its content does not vanish
  // before the drawer leaves the screen.
  const [shown, setShown] = useState(entry);
  const [shownSiblings, setShownSiblings] = useState(siblings);
  const [shownGroupLabel, setShownGroupLabel] = useState(groupLabel);
  const [shownIndex, setShownIndex] = useState(currentIndex);
  const [wasOpen, setWasOpen] = useState(entry !== null);
  const [sheetPercent, setSheetPercent] = useState(DEFAULT_SHEET_PERCENT);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<"main" | "detail" | null>(null);
  const [complexOverride, setComplexOverride] = useState<{
    key: string;
    expanded: boolean;
  } | null>(null);
  const lightboxTriggerRef = useRef<HTMLButtonElement | null>(null);
  const complexListId = useId();
  const isDesktop = useSyncExternalStore(
    subscribeDesktopMedia,
    getDesktopSnapshot,
    getDesktopServerSnapshot,
  );

  if (
    entry &&
    (entry !== shown ||
      siblings !== shownSiblings ||
      groupLabel !== shownGroupLabel ||
      currentIndex !== shownIndex)
  ) {
    setShown(entry);
    setShownSiblings(siblings);
    setShownGroupLabel(groupLabel);
    setShownIndex(currentIndex);
    if (entry.id !== shown?.id && lightboxPhotoId !== null) {
      setLightboxPhotoId(null);
    }
  }
  if (entry !== null && !wasOpen) {
    setWasOpen(true);
    setSheetPercent(DEFAULT_SHEET_PERCENT);
  } else if (entry === null && wasOpen) {
    setWasOpen(false);
    if (lightboxPhotoId !== null) setLightboxPhotoId(null);
    if (complexOverride !== null) setComplexOverride(null);
  }

  const fullScreen = isFullScreenSheet(sheetPercent);

  const applyPanelDom = useCallback((heightCss: string | null, dragging: boolean, isFull: boolean) => {
    const panel = panelRef.current;
    if (!panel) return;
    if (heightCss) panel.style.setProperty("--sheet-live-height", heightCss);
    else panel.style.removeProperty("--sheet-live-height");
    panel.dataset.dragging = String(dragging);
    panel.dataset.fullscreen = String(isFull);
  }, []);

  const syncRestingMetrics = useCallback(
    (percent: number) => {
      if (typeof window === "undefined" || isDesktopWidth(window.innerWidth)) {
        const heightCss = sheetHeightCss(percent);
        applyPanelDom(heightCss, false, isFullScreenSheet(percent));
        onSheetMetricsChange?.({ heightCss: null, dragging: false, coversControls: false });
        return;
      }
      const viewportHeight = window.innerHeight;
      const clampedPercent = clampRestingSheetPercent(percent, viewportHeight);
      const heightCss = sheetHeightCss(clampedPercent);
      const isFull = isFullScreenSheet(clampedPercent);
      applyPanelDom(heightCss, false, isFull);

      const heightPx = (viewportHeight * clampedPercent) / 100;
      onSheetMetricsChange?.({
        heightCss,
        dragging: false,
        coversControls: shouldHideMapControls(heightPx, viewportHeight),
      });
    },
    [applyPanelDom, onSheetMetricsChange],
  );

  useLayoutEffect(() => {
    if (!entry) {
      dragRef.current = null;
      if (panelRef.current) panelRef.current.dataset.dragging = "false";
      onSheetMetricsChange?.({ heightCss: null, dragging: false, coversControls: false });
      return;
    }
    if (dragRef.current?.hasMoved) return;
    syncRestingMetrics(sheetPercent);
  }, [entry, sheetPercent, syncRestingMetrics, onSheetMetricsChange]);

  useEffect(() => {
    if (!entry) return;
    const onResize = () => {
      if (dragRef.current?.hasMoved) return;
      syncRestingMetrics(sheetPercent);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [entry, sheetPercent, syncRestingMetrics]);

  const toggleExpanded = useCallback(() => {
    const nextPercent = isFullScreenSheet(sheetPercent) ? DEFAULT_SHEET_PERCENT : MAX_SHEET_PERCENT;
    setSheetPercent(nextPercent);
    syncRestingMetrics(nextPercent);
  }, [sheetPercent, syncRestingMetrics]);

  const handleSheetPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || isDesktopWidth(window.innerWidth)) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a")) return;
    const panel = panelRef.current;
    if (!panel) return;

    const startHeightPx = panel.getBoundingClientRect().height;
    const viewportHeight = window.innerHeight;
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeightPx,
      viewportHeight,
      currentHeightPx: startHeightPx,
      hasMoved: false,
      startedOnHandle: Boolean(target?.closest("[data-sheet-handle]")),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const handleSheetPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      const deltaY = drag.startY - event.clientY;
      if (!drag.hasMoved && Math.abs(deltaY) < DRAG_ACTIVATION_PX) return;
      drag.hasMoved = true;

      const nextHeightPx = clampDragSheetHeightPx(drag.startHeightPx + deltaY, drag.viewportHeight);
      drag.currentHeightPx = nextHeightPx;

      const heightCss = `${Math.round(nextHeightPx)}px`;
      const isFull = nextHeightPx >= drag.viewportHeight - 2;
      applyPanelDom(heightCss, true, isFull);
      onSheetMetricsChange?.({
        heightCss,
        dragging: true,
        coversControls: shouldHideMapControls(nextHeightPx, drag.viewportHeight),
      });
    },
    [applyPanelDom, onSheetMetricsChange],
  );

  const handleSheetPointerEnd = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      dragRef.current = null;

      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }

      if (event.type === "pointercancel") {
        syncRestingMetrics(sheetPercent);
        return;
      }

      if (!drag.hasMoved) {
        if (drag.startedOnHandle) toggleExpanded();
        return;
      }

      const result = resolveSheetRelease(drag.currentHeightPx, drag.viewportHeight);
      if (result.action === "dismiss") {
        if (panelRef.current) panelRef.current.dataset.dragging = "false";
        onSheetMetricsChange?.({ heightCss: null, dragging: false, coversControls: false });
        onClose();
        return;
      }

      setSheetPercent(result.percent);
      syncRestingMetrics(result.percent);
    },
    [onClose, onSheetMetricsChange, sheetPercent, syncRestingMetrics, toggleExpanded],
  );

  const handleDragHandleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (isDesktopWidth(window.innerWidth)) return;
      const viewportHeight = window.innerHeight;
      if (event.key === "ArrowUp") {
        event.preventDefault();
        const next = clampRestingSheetPercent(
          Math.round(sheetPercent + KEYBOARD_RESIZE_STEP_PERCENT),
          viewportHeight,
        );
        setSheetPercent(next);
        syncRestingMetrics(next);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        const next = clampRestingSheetPercent(
          Math.round(sheetPercent - KEYBOARD_RESIZE_STEP_PERCENT),
          viewportHeight,
        );
        setSheetPercent(next);
        syncRestingMetrics(next);
      } else if (event.key === "Home") {
        event.preventDefault();
        setSheetPercent(MAX_SHEET_PERCENT);
        syncRestingMetrics(MAX_SHEET_PERCENT);
      } else if (event.key === "End") {
        event.preventDefault();
        const next = clampRestingSheetPercent(DEFAULT_SHEET_PERCENT, viewportHeight);
        setSheetPercent(next);
        syncRestingMetrics(next);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleExpanded();
      }
    },
    [sheetPercent, syncRestingMetrics, toggleExpanded],
  );

  useEffect(() => {
    const closedId = previousId.current;
    previousId.current = entry?.id ?? null;
    if (entry?.id === closedId) return;

    if (entry) {
      if (preserveFocusRef?.current) {
        preserveFocusRef.current = false;
        return;
      }
      headingRef.current?.focus({ preventScroll: true });
      return;
    }

    const active = document.activeElement;
    const focusIsLost = !active || active === document.body || panelRef.current?.contains(active);
    if (focusIsLost) {
      document.querySelector<HTMLElement>(".maplibregl-canvas")?.focus();
    }
  }, [entry, preserveFocusRef]);

  const section = shown ? sectionsById.get(shown.section) : null;
  const showDisclaimer = shown ? hasDisclaimer(shown) : false;
  const tone = shown ? disclaimerTone(shown) : "minor";

  const hasSpecificNotes = shown
    ? Boolean(
        shown.factCheck.errorCorrection ||
          shown.factCheck.datingContextNote ||
          shown.factCheck.commissionNote ||
          shown.factCheck.extraNote ||
          shown.factCheck.openQuestion,
      )
    : false;

  const mapsUrl = shown?.coordinates
    ? `https://www.google.com/maps/search/?api=1&query=${shown.coordinates[1]},${shown.coordinates[0]}`
    : null;
  const entryCategory = shown ? categoryForEntry(shown) : null;
  const entryVariant = shown?.factCheck.commissionLabel ? "regional" : "gupta";
  const displayOrdinal = shownIndex >= 0 ? shownIndex + 1 : 1;

  const shownMainImage = shown?.image;
  const shownDetailImage = shown?.detailImage;
  const lightboxPhotos = useMemo<readonly LightboxPhoto[]>(() => {
    const items: LightboxPhoto[] = [];
    if (shownMainImage) {
      items.push({ id: "main", label: "Setting & façade", image: shownMainImage });
    }
    if (shownDetailImage) {
      items.push({ id: "detail", label: "Detail view", image: shownDetailImage });
    }
    return items;
  }, [shownDetailImage, shownMainImage]);

  const complexKey = shownSiblings.length > 1 ? shownSiblings[0].id : null;
  const defaultComplexExpanded = isDesktop && shownSiblings.length <= DESKTOP_AUTO_EXPAND_LIMIT;
  const isComplexExpanded =
    complexKey !== null && complexOverride?.key === complexKey
      ? complexOverride.expanded
      : defaultComplexExpanded;
  const complexHeading = formatComplexHeading(shownGroupLabel);

  const handleToggleComplexDisclosure = useCallback(() => {
    if (!complexKey) return;
    const nextExpanded = !isComplexExpanded;
    setComplexOverride({
      key: complexKey,
      expanded: nextExpanded,
    });
    if (
      nextExpanded &&
      typeof window !== "undefined" &&
      !isDesktopWidth(window.innerWidth) &&
      !fullScreen
    ) {
      toggleExpanded();
    }
  }, [complexKey, fullScreen, isComplexExpanded, toggleExpanded]);

  const openLightbox = (id: "main" | "detail", trigger: HTMLButtonElement | null) => {
    lightboxTriggerRef.current = trigger;
    setLightboxPhotoId(id);
  };

  const closeLightbox = useCallback(() => {
    setLightboxPhotoId(null);
    lightboxTriggerRef.current?.focus();
  }, []);

  return (
    <section
      ref={panelRef}
      className={styles.panel}
      data-open={entry !== null}
      data-expanded={fullScreen}
      inert={entry === null}
      aria-label="Site details"
    >
      {shown ? (
        <div
          className={styles.sheetTop}
          onPointerDown={handleSheetPointerDown}
          onPointerMove={handleSheetPointerMove}
          onPointerUp={handleSheetPointerEnd}
          onPointerCancel={handleSheetPointerEnd}
        >
          <div
            className={styles.dragHandle}
            data-sheet-handle=""
            role="separator"
            aria-orientation="horizontal"
            aria-label="Drag to resize site details"
            data-tooltip="Drag or tap to resize site details"
            aria-valuemin={MIN_SHEET_PERCENT}
            aria-valuemax={MAX_SHEET_PERCENT}
            aria-valuenow={Math.round(sheetPercent)}
            tabIndex={0}
            onKeyDown={handleDragHandleKeyDown}
          >
            <span className={styles.dragPill} aria-hidden="true" />
          </div>
          <header className={styles.panelHeader}>
            <nav className={styles.navigation} aria-label="Catalogue navigation">
              <button
                type="button"
                className={styles.iconButton}
                onClick={onPrevEntry}
                aria-label="Previous site"
                data-tooltip="Previous site in catalogue"
              >
                <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                  <path
                    d="M12.5 4.8 7.3 10l5.2 5.2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
              <span className={styles.position}>
                {String(displayOrdinal).padStart(3, "0")} / {totalSites}
              </span>
              <button
                type="button"
                className={styles.iconButton}
                onClick={onNextEntry}
                aria-label="Next site"
                data-tooltip="Next site in catalogue"
              >
                <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                  <path
                    d="m7.5 4.8 5.2 5.2-5.2 5.2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </nav>
            <div className={styles.actions}>
              <button
                type="button"
                className={`${styles.iconButton} ${styles.expand}`}
                aria-expanded={fullScreen}
                aria-label={fullScreen ? "Collapse details" : "Expand details to full screen"}
                data-tooltip={fullScreen ? "Restore sheet height" : "Expand details to full screen"}
                onClick={toggleExpanded}
              >
                <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
                  <path
                    d="m5 12.2 5-5 5 5"
                    stroke="currentColor"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </svg>
              </button>
              <button
                type="button"
                className={styles.iconButton}
                onClick={onClose}
                aria-label={`Close ${shown.name}`}
                data-tooltip="Close site details"
              >
                <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                  <path
                    d="M5 5l10 10M15 5L5 15"
                    stroke="currentColor"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                    fill="none"
                  />
                </svg>
              </button>
            </div>
          </header>
        </div>
      ) : null}
      {shown ? (
        // Keyed by entry id so each selection resets scroll position to the top.
        <div key={shown.id} className={styles.scroll}>
          <article className={styles.article}>
            {/* 1. Museum folio header: catalogue number, section, symbol, monument title, dating, locality */}
            <div className={styles.eyebrow}>
              <span className={styles.entryNo}>№ {shown.id}</span>
              {section ? <span className={styles.eyebrowSep} aria-hidden="true">/</span> : null}
              {section ? <span className={styles.sectionTag}>{section.shortLabel}</span> : null}
              {shown.factCheck.commissionLabel ? (
                <span className={styles.commissionBadge}>{shown.factCheck.commissionLabel}</span>
              ) : null}
            </div>

            <div className={styles.titleRow}>
              {entryCategory ? (
                <SiteCategoryIcon
                  category={entryCategory}
                  variant={entryVariant}
                  size={32}
                  className={styles.titleIcon}
                  decorative={false}
                />
              ) : null}
              <h2 ref={headingRef} tabIndex={-1} className={styles.name}>
                {shown.name}
              </h2>
            </div>

            <p className={styles.dating}>{shown.dating}</p>

            <p className={styles.locality}>
              {shown.location}
              {shown.approximateLocation ? (
                <span className={styles.approximate}>Approximate locality</span>
              ) : null}
              {mapsUrl ? (
                <span className={styles.inlineMapLink}>
                  {" · "}
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tooltip="Open site coordinates in Google Maps"
                  >
                    Google Maps ↗
                  </a>
                </span>
              ) : null}
            </p>

            {/* Co-located monument disclosure list for multi-entry archaeological complexes */}
            {shownSiblings.length > 1 && complexKey ? (
              <nav
                className={styles.complexDisclosure}
                aria-label={`${shownGroupLabel ?? "Co-located"} entries`}
              >
                <button
                  type="button"
                  className={styles.complexTrigger}
                  aria-expanded={isComplexExpanded}
                  aria-controls={complexListId}
                  data-tooltip={
                    isComplexExpanded
                      ? `Collapse ${shownSiblings.length} co-located entries`
                      : `Show all ${shownSiblings.length} co-located entries`
                  }
                  onClick={handleToggleComplexDisclosure}
                >
                  <span className={styles.complexTriggerText}>
                    <span className={styles.complexHeading}>{complexHeading}</span>
                    <span className={styles.complexDot} aria-hidden="true">
                      ·
                    </span>
                    <span className={styles.complexCount}>
                      {shownSiblings.length} entries
                    </span>
                  </span>
                  <svg
                    className={styles.complexChevron}
                    viewBox="0 0 20 20"
                    width="15"
                    height="15"
                    aria-hidden="true"
                  >
                    <path
                      d="m5.5 7.5 4.5 4.5 4.5-4.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.65"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <div
                  id={complexListId}
                  className={styles.complexListWrap}
                  hidden={!isComplexExpanded}
                >
                  {isComplexExpanded ? (
                    <ul className={styles.complexList}>
                      {shownSiblings.map((sib) => {
                        const isCurrent = sib.id === shown.id;
                        const rowLabel = formatComplexEntryLabel(
                          sib,
                          shownGroupLabel,
                          groupTabLabels,
                        );
                        return (
                          <li key={sib.id}>
                            <button
                              type="button"
                              className={styles.complexRow}
                              aria-current={isCurrent ? "true" : undefined}
                              data-tooltip={
                                isCurrent
                                  ? `Currently viewing: ${sib.name}`
                                  : `View ${sib.name}`
                              }
                              onClick={() => onSelectEntry(sib.id)}
                            >
                              <span className={styles.complexRowIcon} aria-hidden="true">
                                <MotifCanvas motif={resolveMotif(sib)} size={20} />
                              </span>
                              <span className={styles.complexRowLabel}>{rowLabel}</span>
                              {isCurrent ? (
                                <span
                                  className={styles.complexRowCurrentMark}
                                  aria-hidden="true"
                                />
                              ) : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              </nav>
            ) : null}

            {/* 2. Tipped-in archival hero photograph */}
            {shown.image ? (
              <figure className={styles.heroFigure}>
                <div className={styles.plateMount}>
                  <button
                    type="button"
                    className={styles.photoTrigger}
                    aria-label={`Zoom photograph: ${shown.image.caption || shown.name}`}
                    data-tooltip="Inspect photograph at full size"
                    onClick={(e) => openLightbox("main", e.currentTarget)}
                  >
                    <Image
                      src={shown.image.src}
                      alt={shown.image.caption || shown.name}
                      width={shown.image.width}
                      height={shown.image.height}
                      sizes="(max-width: 859px) 100vw, 350px"
                      loading="eager"
                      unoptimized={
                        shown.image.src.startsWith("/api/media/") || shown.image.src.startsWith("blob:")
                      }
                      className={styles.photo}
                    />
                    <span className={styles.zoomCue} aria-hidden="true">
                      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                        <circle cx="7" cy="7" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                        <path d="M10.6 10.6 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      </svg>
                      Inspect
                    </span>
                  </button>
                </div>
                <figcaption className={styles.figcaption}>
                  {shown.image.caption ? (
                    <span className={styles.caption}>{shown.image.caption}</span>
                  ) : null}
                  <span className={styles.credit}>
                    {shown.image.date ? (
                      <>
                        <span className={styles.photoDate}>{shown.image.date}</span>
                        {" · "}
                      </>
                    ) : null}
                    {shown.image.creditUrl ? (
                      <a
                        href={shown.image.creditUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-tooltip={`Open source page for ${shown.image.credit}`}
                      >
                        {shown.image.credit}
                      </a>
                    ) : (
                      shown.image.credit
                    )}
                    {" · "}
                    {shown.image.licenceUrl ? (
                      <a
                        href={shown.image.licenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-tooltip={`Read ${shown.image.licence} licence terms`}
                      >
                        {shown.image.licence}
                      </a>
                    ) : (
                      shown.image.licence
                    )}
                  </span>
                </figcaption>
              </figure>
            ) : shown.illustrationDoc ? (
              <p className={styles.docNote}>
                <strong>Documentation: </strong>
                {shown.illustrationDoc.url ? (
                  <a
                    href={shown.illustrationDoc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tooltip="Open external archaeological documentation"
                  >
                    {shown.illustrationDoc.label} ↗
                  </a>
                ) : (
                  shown.illustrationDoc.label
                )}
              </p>
            ) : shown.excludedImageNotice ? (
              <p className={styles.docNote}>{shown.excludedImageNotice}</p>
            ) : null}

            {/* 3. Patronage and historical motive ledger */}
            <dl className={styles.leadFacts}>
              <div>
                <dt>Patron or builder</dt>
                <dd>{shown.patron}</dd>
              </div>
              {shown.motive?.trim() ? (
                <div>
                  <dt>Historical motive</dt>
                  <dd>{shown.motive}</dd>
                </div>
              ) : null}
            </dl>

            {/* 4. Catalogue narrative in Spectral (untouched historical prose) */}
            <p className={styles.body}>{shown.description}</p>

            {/* 5. Optional zoomable detail photograph (contained, never cropped) */}
            {shown.detailImage ? (
              <section className={styles.detailBlock} aria-label="Sculpture or inscription detail">
                <h3 className={styles.sectionLabel}>Detail plate · Sculpture &amp; epigraphy</h3>
                <figure className={styles.detailFigure}>
                  <div className={styles.detailMount}>
                    <button
                      type="button"
                      className={styles.detailPhotoTrigger}
                      aria-label={`Zoom detail photograph: ${shown.detailImage.caption || shown.name}`}
                      data-tooltip="Inspect detail plate at full size"
                      onClick={(e) => openLightbox("detail", e.currentTarget)}
                    >
                      <Image
                        src={shown.detailImage.src}
                        alt={shown.detailImage.caption || `${shown.name} detail`}
                        width={shown.detailImage.width}
                        height={shown.detailImage.height}
                        sizes="(max-width: 859px) 100vw, 170px"
                        unoptimized={
                          shown.detailImage.src.startsWith("/api/media/") ||
                          shown.detailImage.src.startsWith("blob:")
                        }
                        className={styles.detailPhoto}
                      />
                      <span className={styles.zoomCue} aria-hidden="true">
                        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                          <circle cx="7" cy="7" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                          <path d="M10.6 10.6 14 14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                        </svg>
                        Inspect
                      </span>
                    </button>
                  </div>
                  <figcaption className={styles.detailCaption}>
                    {shown.detailImage.caption ? (
                      <span className={styles.caption}>{shown.detailImage.caption}</span>
                    ) : null}
                    <span className={styles.credit}>
                      {shown.detailImage.date ? (
                        <>
                          <span className={styles.photoDate}>{shown.detailImage.date}</span>
                          {" · "}
                        </>
                      ) : null}
                      {shown.detailImage.creditUrl ? (
                        <a
                          href={shown.detailImage.creditUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-tooltip={`Open source page for ${shown.detailImage.credit}`}
                        >
                          {shown.detailImage.credit}
                        </a>
                      ) : (
                        shown.detailImage.credit
                      )}
                      {" · "}
                      {shown.detailImage.licenceUrl ? (
                        <a
                          href={shown.detailImage.licenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-tooltip={`Read ${shown.detailImage.licence} licence terms`}
                        >
                          {shown.detailImage.licence}
                        </a>
                      ) : (
                        shown.detailImage.licence
                      )}
                    </span>
                  </figcaption>
                </figure>
              </section>
            ) : null}

            {/* 6. Optional paired inscription original text & translation plate */}
            {shown.inscription ? (
              <section className={styles.inscriptionBlock} aria-label="Inscription text and translation">
                <FolioLotusOrnament />
                <div className={styles.inscriptionHeader}>
                  <h3 className={styles.sectionLabel}>Inscription</h3>
                  {(shown.inscription.script || shown.inscription.date) ? (
                    <span className={styles.inscriptionMeta}>
                      {[shown.inscription.script, shown.inscription.date].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                </div>
                <div className={styles.inscriptionGrid}>
                  <div className={styles.inscriptionCol}>
                    <h4 className={styles.inscriptionColLabel}>Original text</h4>
                    <p className={styles.inscriptionText}>{shown.inscription.originalText}</p>
                  </div>
                  <div className={styles.inscriptionCol}>
                    <h4 className={styles.inscriptionColLabel}>Translation</h4>
                    <p className={styles.inscriptionTranslation}>{shown.inscription.translation}</p>
                  </div>
                </div>
                {shown.inscription.source ? (
                  <p className={styles.inscriptionSource}>Edition: {shown.inscription.source}</p>
                ) : null}
              </section>
            ) : null}

            {/* 7. Scholarly bibliography and coordinates */}
            <details className={styles.sources}>
              <summary data-tooltip="Show or hide scholarly sources and coordinates">
                <span className={styles.sourcesSummaryTitle}>
                  Sources ({shown.sources.length})
                </span>
                <span className={styles.sourceCodes}>
                  {shown.sources.map((s) => s.code).join(" · ")}
                </span>
              </summary>
              <div className={styles.coords}>
                {mapsUrl ? (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tooltip="Open site coordinates in Google Maps"
                  >
                    Open in Google Maps ↗
                  </a>
                ) : null}
                {shown.coordinateDisplay ? (
                  <span className={styles.coordValue}>{shown.coordinateDisplay}</span>
                ) : null}
                {shown.coordinateSourceUrl ? (
                  <a
                    href={shown.coordinateSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tooltip="Open coordinate provenance reference"
                  >
                    {shown.coordinateNote}
                  </a>
                ) : (
                  <span>{shown.coordinateNote}</span>
                )}
              </div>
              <ul className={styles.sourceList}>
                {shown.sources.map((src, idx) => {
                  const ref = sourcesByCode.get(src.code);
                  // Keep the footprint citation readable while using Google Maps for map links.
                  const citationUrl = ref?.url?.startsWith("https://www.openstreetmap.org/") ? null : ref?.url;
                  return (
                    <li key={`${src.code}-${idx}`}>
                      <span className={styles.sourceCode}>{src.code}</span>
                      {src.detail ? <span className={styles.sourceDetail}> {src.detail}</span> : null}
                      {ref ? (
                        <span className={styles.sourceCitation}>
                          {" — "}
                          {citationUrl ? (
                            <a
                              href={citationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-tooltip={`Open source reference (${src.code})`}
                            >
                              {ref.citation}
                            </a>
                          ) : (
                            ref.citation
                          )}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </details>

            {showDisclaimer ? (
              <aside className={styles.disclaimer} data-tone={tone} aria-label="Source disclaimer">
                <h3 className={styles.disclaimerHeading}>{disclaimerTitle(shown, tone)}</h3>

                {shown.factCheck.errorCorrection ? (
                  <p className={styles.disclaimerText}>
                    <strong>Catalogue states:</strong> {shown.factCheck.errorCorrection.catalogueSays}.{" "}
                    <strong>Fact-check:</strong> {shown.factCheck.errorCorrection.correction}.
                  </p>
                ) : null}

                {shown.factCheck.datingContextNote ? (
                  <p className={styles.disclaimerText}>{shown.factCheck.datingContextNote}</p>
                ) : null}

                {shown.factCheck.commissionNote ? (
                  <p className={styles.disclaimerText}>{shown.factCheck.commissionNote}</p>
                ) : null}

                {shown.factCheck.extraNote ? (
                  <p className={styles.disclaimerText}>{shown.factCheck.extraNote}</p>
                ) : null}

                {shown.factCheck.openQuestion ? (
                  <p className={styles.disclaimerText}>
                    <strong>Open check:</strong> {shown.factCheck.openQuestion}
                  </p>
                ) : null}

                {!hasSpecificNotes && shown.factCheck.verdict === "minor" ? (
                  <p className={styles.disclaimerText}>
                    Flagged in the Gupta Sites Guide audit with minor wording, rounding, or coordinate-precision
                    caveats (e.g. a town-level point or a debated date stated briefly).
                  </p>
                ) : null}

                {!hasSpecificNotes && shown.factCheck.verdict === "questionable" ? (
                  <p className={styles.disclaimerText}>
                    Flagged in the Gupta Sites Guide audit as a questionable Gupta-period inclusion or an
                    attribution that could not be independently confirmed.
                  </p>
                ) : null}
              </aside>
            ) : null}
          </article>
        </div>
      ) : null}

      {shown && lightboxPhotoId && lightboxPhotos.length > 0 ? (
        <PhotoLightbox
          siteName={shown.name}
          photos={lightboxPhotos}
          activeId={lightboxPhotoId}
          onSelectId={setLightboxPhotoId}
          onClose={closeLightbox}
        />
      ) : null}
    </section>
  );
}

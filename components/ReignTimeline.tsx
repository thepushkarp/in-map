"use client";

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { NEIGHBOUR_LABELS_BY_ID, type ReignId, type ReignStop } from "@/data/reigns";
import { RULER_PROFILES } from "@/data/rulers";
import { evaluateSiteForReign } from "@/lib/site-dates";
import RulerPanel, { type RulerTab } from "./RulerPanel";
import type { SiteDateInfo } from "@/lib/site-dates";
import styles from "./ReignTimeline.module.css";

export type ReignTimelineProps = {
  reigns: readonly ReignStop[];
  activeReignId: ReignId;
  onSelectReign: (id: ReignId) => void;
  onExpandedChange?: (expanded: boolean) => void;
  /** Called when the collapsed bottom pill is opened while set to All eras (jumps to Chandragupta II peak). */
  onOpenPeak?: () => void;
  /** Resets reign to All eras and restores site layers (clears political overlays). */
  onResetAll?: () => void;
  siteDates: readonly { id: string; info: SiteDateInfo }[];
  /** Whether the approximate Gupta territory outline is drawn for the chosen reign. */
  showBoundaries: boolean;
  onShowBoundariesChange: (show: boolean) => void;
  /** Whether contemporary neighbouring kingdoms are drawn for the chosen reign. */
  showKingdoms: boolean;
  onShowKingdomsChange: (show: boolean) => void;
  /** True while the atlas is stepping through the reigns by itself. */
  isPlaying: boolean;
  onTogglePlay: () => void;
  /** Each change opens the panel (used when triggered from elsewhere, e.g. India at the peak). */
  expandSignal?: number;
  /** Looks up an entry's name, for the list of dated records in a ruler's profile. */
  getSiteName?: (id: string) => string | undefined;
  onOpenSite?: (id: string) => void;
  disabled?: boolean;
};

const TIMELINE_START_YEAR = 319;
const TIMELINE_END_YEAR = 675;
const TIMELINE_SPAN = TIMELINE_END_YEAR - TIMELINE_START_YEAR;

const STOP_SHORT_LABELS: Readonly<Record<ReignId, string>> = {
  all: "All eras",
  "chandragupta-i": "Chandra I",
  samudragupta: "Samudra",
  "chandragupta-ii": "Chandra II",
  "kumaragupta-i": "Kumara I",
  skandagupta: "Skanda",
  "later-imperial": "Later imperial",
  "post-imperial": "550–675",
};

const COIN_MONOGRAMS: Readonly<Record<ReignId, string>> = {
  all: "All",
  "chandragupta-i": "C·I",
  samudragupta: "S",
  "chandragupta-ii": "C·II",
  "kumaragupta-i": "K·I",
  skandagupta: "Sk",
  "later-imperial": "LG",
  "post-imperial": "550+",
};

function yearToPercent(year: number): number {
  const raw = ((year - TIMELINE_START_YEAR) / TIMELINE_SPAN) * 100;
  return Math.min(100, Math.max(0, raw));
}

function getStopLabel(reign: ReignStop): string {
  return STOP_SHORT_LABELS[reign.id] ?? reign.shortLabel;
}

function getCoinMonogram(reign: ReignStop): string {
  return COIN_MONOGRAMS[reign.id] ?? reign.shortLabel.slice(0, 2);
}

function AllErasMedallion() {
  const gradId = useId();
  return (
    <svg
      className={styles.medallionSvg}
      viewBox="0 0 36 36"
      width="36"
      height="36"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="42%" cy="35%" r="68%">
          <stop offset="0%" stopColor="#fdf8ea" />
          <stop offset="68%" stopColor="#efe1be" />
          <stop offset="100%" stopColor="#d4ba84" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="16.2" fill={`url(#${gradId})`} stroke="#9a7228" strokeWidth="1" />
      <circle
        cx="18"
        cy="18"
        r="13.6"
        fill="none"
        stroke="#b2832b"
        strokeWidth="0.65"
        strokeDasharray="1.4 1.6"
      />
      {/* 8-petal Gupta brass compass/rosette */}
      <g fill="#c4963a" opacity="0.88">
        <path d="M18 4.8 L19.8 14.5 L18 16.5 L16.2 14.5 Z" />
        <path d="M18 31.2 L19.8 21.5 L18 19.5 L16.2 21.5 Z" />
        <path d="M4.8 18 L14.5 16.2 L16.5 18 L14.5 19.8 Z" />
        <path d="M31.2 18 L21.5 16.2 L19.5 18 L21.5 19.8 Z" />
      </g>
      <g fill="#9e7427" opacity="0.72">
        <path d="M8.8 8.8 L16.1 14.9 L14.9 16.1 Z" />
        <path d="M27.2 8.8 L21.1 16.1 L19.9 14.9 Z" />
        <path d="M27.2 27.2 L19.9 21.1 L21.1 19.9 Z" />
        <path d="M8.8 27.2 L14.9 19.9 L16.1 21.1 Z" />
      </g>
      <circle cx="18" cy="18" r="4.1" fill="#f7f1e3" stroke="#8f631c" strokeWidth="0.9" />
      <circle cx="18" cy="18" r="2" fill="#9e3223" />
    </svg>
  );
}

function PostImperialMedallion() {
  const gradId = useId();
  return (
    <svg
      className={styles.medallionSvg}
      viewBox="0 0 36 36"
      width="36"
      height="36"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradId} cx="40%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#6c4558" />
          <stop offset="65%" stopColor="#4c2d3d" />
          <stop offset="100%" stopColor="#351d2a" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="16.2" fill={`url(#${gradId})`} stroke="#b88c3b" strokeWidth="1" />
      <circle
        cx="18"
        cy="18"
        r="13.7"
        fill="none"
        stroke="#d8b263"
        strokeWidth="0.7"
        strokeDasharray="1.5 1.8"
        opacity="0.82"
      />
      {/* Architectural gavaksa / lotus rosette framing 550+ */}
      <g fill="none" stroke="#dfc07a" strokeWidth="0.8" opacity="0.58">
        <path d="M8.5 14.5 C10.5 8.5, 25.5 8.5, 27.5 14.5" />
        <path d="M8.5 21.5 C10.5 27.5, 25.5 27.5, 27.5 21.5" />
      </g>
      <circle cx="18" cy="7.3" r="1.2" fill="#e5c87f" />
      <circle cx="18" cy="28.7" r="1.2" fill="#e5c87f" />
      <text
        x="18"
        y="20.6"
        textAnchor="middle"
        className={styles.medallionTextPlum}
      >
        550+
      </text>
    </svg>
  );
}

function GoldCoinFallback({ monogram }: { monogram: string }) {
  const gradId = useId();
  return (
    <span className={styles.coinFallback} aria-hidden="true">
      <svg
        className={styles.medallionSvg}
        viewBox="0 0 36 36"
        width="36"
        height="36"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={gradId} cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#f4df9a" />
            <stop offset="52%" stopColor="#cf9e42" />
            <stop offset="100%" stopColor="#8a601b" />
          </radialGradient>
        </defs>
        <circle cx="18" cy="18" r="16.4" fill={`url(#${gradId})`} />
        <circle
          cx="18"
          cy="18"
          r="13.4"
          fill="none"
          stroke="#6b4610"
          strokeWidth="0.85"
          strokeDasharray="1.4 1.6"
          opacity="0.72"
        />
        <circle
          cx="18"
          cy="18"
          r="11.4"
          fill="none"
          stroke="#fff2c2"
          strokeWidth="0.6"
          opacity="0.55"
        />
        <text
          x="18"
          y="21.4"
          textAnchor="middle"
          className={styles.medallionTextGold}
        >
          {monogram}
        </text>
      </svg>
    </span>
  );
}

function ReignMedallion({
  reign,
  imageFailed,
  onImageError,
}: {
  reign: ReignStop;
  imageFailed: boolean;
  onImageError: (id: ReignId) => void;
}) {
  if (reign.id === "all") {
    return <AllErasMedallion />;
  }
  if (reign.id === "post-imperial") {
    return <PostImperialMedallion />;
  }
  if (reign.coinSrc && !imageFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={reign.coinSrc}
        alt=""
        className={styles.coinImg}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => onImageError(reign.id)}
      />
    );
  }
  return <GoldCoinFallback monogram={getCoinMonogram(reign)} />;
}

export function ReignTimeline({
  reigns,
  activeReignId,
  onSelectReign,
  onExpandedChange,
  onOpenPeak,
  onResetAll,
  siteDates,
  showBoundaries,
  onShowBoundariesChange,
  showKingdoms,
  onShowKingdomsChange,
  isPlaying,
  onTogglePlay,
  expandSignal = 0,
  getSiteName,
  onOpenSite,
  disabled = false,
}: ReignTimelineProps) {
  const drawerId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const [rulerTab, setRulerTab] = useState<RulerTab | null>(null);
  const [failedCoins, setFailedCoins] = useState<Partial<Record<ReignId, boolean>>>({});
  const stopButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Opened from outside (e.g. India at the peak of Gupta Empire or Family tree): adopt during render.
  const [seenExpandSignal, setSeenExpandSignal] = useState(expandSignal);
  if (expandSignal !== seenExpandSignal) {
    setSeenExpandSignal(expandSignal);
    setIsExpanded(true);
  }

  const handleToggleDrawer = useCallback(() => {
    const next = !isExpanded;
    if (next && activeReignId === "all") {
      onOpenPeak?.();
    }
    setIsExpanded(next);
    onExpandedChange?.(next);
  }, [activeReignId, isExpanded, onExpandedChange, onOpenPeak]);

  const handleResetAndClose = useCallback(() => {
    if (onResetAll) {
      onResetAll();
    } else {
      onSelectReign("all");
    }
    if (isExpanded) {
      setIsExpanded(false);
      onExpandedChange?.(false);
    }
  }, [isExpanded, onExpandedChange, onResetAll, onSelectReign]);

  const handleImageError = useCallback((id: ReignId) => {
    setFailedCoins((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const activeIndex = useMemo(() => {
    const idx = reigns.findIndex((item) => item.id === activeReignId);
    return idx >= 0 ? idx : 0;
  }, [reigns, activeReignId]);

  const activeReign = reigns[activeIndex];
  const rulerProfile = activeReign ? RULER_PROFILES[activeReign.id] : undefined;

  // Entries of the atlas whose date falls inside the chosen reign.
  const datedRecords = useMemo(() => {
    if (!activeReign || activeReign.id === "all") return [];
    return siteDates
      .filter(
        ({ info }) =>
          evaluateSiteForReign(info, activeReign.startYear, activeReign.endYear) === "exact",
      )
      .map(({ id }) => ({ id, name: getSiteName?.(id) ?? `Entry ${id}` }));
  }, [activeReign, getSiteName, siteDates]);

  const handleStopKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
      if (disabled || reigns.length === 0) return;
      let nextIndex: number | null = null;
      if (event.key === "ArrowRight") {
        nextIndex = Math.min(reigns.length - 1, index + 1);
      } else if (event.key === "ArrowLeft") {
        nextIndex = Math.max(0, index - 1);
      } else if (event.key === "Home") {
        nextIndex = 0;
      } else if (event.key === "End") {
        nextIndex = reigns.length - 1;
      }
      if (nextIndex !== null && nextIndex !== index) {
        event.preventDefault();
        const target = reigns[nextIndex];
        if (target) {
          onSelectReign(target.id);
          stopButtonRefs.current[nextIndex]?.focus();
        }
      }
    },
    [disabled, onSelectReign, reigns],
  );

  if (!activeReign) {
    return null;
  }

  const maxIndex = Math.max(1, reigns.length - 1);
  const scrubPercent = (activeIndex / maxIndex) * 100;

  const rootStyle = {
    "--stop-count": String(reigns.length),
    "--scrub-pct": `${scrubPercent}%`,
    "--reign-fill": activeReign.fillColor,
    "--reign-edge": activeReign.edgeColor,
  } as CSSProperties;

  const isSpecificReign = activeReign.id !== "all";
  const canResetAll = isSpecificReign || showBoundaries || showKingdoms;

  return (
    <section
      className={styles.root}
      style={rootStyle}
      data-tour-target="reign-timeline"
      data-expanded={isExpanded ? "true" : "false"}
      data-specific={isSpecificReign ? "true" : "false"}
      data-disabled={disabled ? "true" : "false"}
      aria-label="Reign timeline"
    >
      {/* Collapsed engraved parchment plate (default on desktop & mobile) */}
      <div className={styles.collapsedWrap} data-tour-target="reign-timeline-pill">
        <button
          type="button"
          className={styles.collapsedPill}
          aria-expanded={isExpanded}
          aria-controls={drawerId}
          data-tooltip={
            isSpecificReign
              ? `Open reign timeline — ${activeReign.label} (${activeReign.dateRange})`
              : "Explore monuments and approximate empire extents across Gupta reigns (319–675 CE)"
          }
          onClick={handleToggleDrawer}
        >
          <span
            className={styles.pillMedallion}
            data-variant={
              activeReign.id === "all"
                ? "all"
                : activeReign.id === "post-imperial"
                  ? "post"
                  : "coin"
            }
            aria-hidden="true"
          >
            <ReignMedallion
              reign={activeReign}
              imageFailed={Boolean(failedCoins[activeReign.id])}
              onImageError={handleImageError}
            />
          </span>
          <span className={styles.pillText}>
            <span className={styles.pillTitle}>
              {isSpecificReign ? "Reign" : "Explore reigns"}
            </span>
            <span
              className={styles.pillDot}
              data-all-eras={!isSpecificReign ? "true" : "false"}
              aria-hidden="true"
            >
              ·
            </span>
            <span
              className={styles.pillActive}
              data-all-eras={!isSpecificReign ? "true" : "false"}
            >
              {isSpecificReign ? activeReign.label : "319–675 CE"}
            </span>
          </span>
          <svg
            className={styles.pillChevron}
            viewBox="0 0 16 16"
            width="13"
            height="13"
            aria-hidden="true"
          >
            <path
              d="m3.8 9.8 4.2-4.2 4.2 4.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {canResetAll ? (
          <button
            type="button"
            className={styles.collapsedReset}
            aria-label="Reset to all eras"
            data-tooltip="Close and reset to all eras"
            onClick={handleResetAndClose}
          >
            ×
          </button>
        ) : null}
      </div>

      {/* Expanded museum parchment instrument */}
      <div id={drawerId} className={styles.plate} data-tour-target="reign-timeline-plate">
        {/* Header: ruler name, date span, play/reset/collapse controls */}
        <div className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <h2 className={styles.rulerName}>{activeReign.label}</h2>
            <span className={styles.dateBadge}>{activeReign.dateRange}</span>
          </div>

          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.playButton}
              aria-pressed={isPlaying}
              data-tooltip={isPlaying ? "Pause the journey" : "Play through the reigns, one after another"}
              onClick={onTogglePlay}
            >
              {isPlaying ? (
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                  <rect x="3.5" y="3" width="3" height="10" rx="0.8" fill="currentColor" />
                  <rect x="9.5" y="3" width="3" height="10" rx="0.8" fill="currentColor" />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                  <path d="M4.5 3v10l8.5-5-8.5-5Z" fill="currentColor" />
                </svg>
              )}
              {isPlaying ? "Pause" : "Play the reigns"}
            </button>
            <button
              type="button"
              className={styles.collapseButton}
              aria-label="Collapse reign timeline"
              aria-expanded={isExpanded}
              aria-controls={drawerId}
              data-tooltip="Collapse reign timeline"
              onClick={handleToggleDrawer}
            >
              <svg
                viewBox="0 0 16 16"
                width="14"
                height="14"
                aria-hidden="true"
              >
                <path
                  d="m3.8 6.2 4.2 4.2 4.2-4.2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              className={styles.resetCloseButton}
              aria-label="Close and reset to all eras"
              data-tooltip="Close and reset to all eras"
              onClick={handleResetAndClose}
            >
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <path
                  d="M4 4l8 8M12 4 4 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Concise historical summary */}
        <p className={styles.summary}>{activeReign.summary}</p>

        {rulerProfile ? (
          <div className={styles.rulerActions}>
            <button type="button" className={styles.rulerAction} onClick={() => setRulerTab("profile")}>
              About {activeReign.id === "later-imperial" ? "these kings" : activeReign.label}
              {rulerProfile.coin ? " & their coins" : ""}
            </button>
          </div>
        ) : null}

        {/* A plain range in place of the old chronology ribbon, with the boundary toggles */}
        <div className={styles.rangeSection}>
          <div className={styles.rangeTrack} aria-hidden="true">
            <span
              className={styles.rangeFill}
              style={{
                left: `${yearToPercent(activeReign.startYear)}%`,
                width: `${Math.max(yearToPercent(activeReign.endYear) - yearToPercent(activeReign.startYear), 1.5)}%`,
              }}
            />
          </div>
          <div className={styles.rangeEnds} aria-hidden="true">
            <span>319 CE</span>
            <span>675 CE</span>
          </div>
          <div className={styles.boundaryToggles} role="group" aria-label="Political map overlays">
            <label className={styles.boundaryToggle}>
              <input
                type="checkbox"
                checked={showBoundaries}
                onChange={(event) => onShowBoundariesChange(event.target.checked)}
              />
              <span>Political boundaries</span>
            </label>
            <label className={styles.boundaryToggle}>
              <input
                type="checkbox"
                checked={showKingdoms}
                onChange={(event) => onShowKingdomsChange(event.target.checked)}
              />
              <span>Contemporary kingdoms</span>
            </label>
          </div>
          <p className={styles.uncertainty}>
            {activeReign.id === "all"
              ? "Toggling boundaries or kingdoms opens the empire at Chandragupta II’s peak (375–415 CE)."
              : "Boundaries are approximate, reconstructed from inscriptions, coin finds, and historical maps."}
          </p>
        </div>

        {/* Gold dinar coin stops (primary chronological selector with full keyboard support) */}
        <div className={styles.stopsScrollWrap}>
          <div className={styles.stopsScroll}>
          <div className={styles.stopsRail} role="group" aria-label="Reign stops">
            {reigns.map((reign, index) => {
              const isActive = reign.id === activeReign.id;
              const variant =
                reign.id === "all"
                  ? "all"
                  : reign.id === "post-imperial"
                    ? "post"
                    : "coin";
              const tooltipText = reign.coinCaption
                ? `${reign.label} (${reign.dateRange}) · ${reign.coinCaption}`
                : `${reign.label} (${reign.dateRange})`;

              return (
                <button
                  key={reign.id}
                  ref={(el) => {
                    stopButtonRefs.current[index] = el;
                  }}
                  type="button"
                  className={styles.stopButton}
                  aria-pressed={isActive}
                  aria-label={`${reign.label}, ${reign.dateRange}`}
                  data-active={isActive ? "true" : "false"}
                  data-tooltip={tooltipText}
                  disabled={disabled}
                  onClick={() => onSelectReign(reign.id)}
                  onKeyDown={(event) => handleStopKeyDown(event, index)}
                >
                  <span
                    className={styles.coinBezel}
                    data-variant={variant}
                    data-active={isActive ? "true" : "false"}
                    aria-hidden="true"
                  >
                    <span className={styles.coinInner}>
                      <ReignMedallion
                        reign={reign}
                        imageFailed={Boolean(failedCoins[reign.id])}
                        onImageError={handleImageError}
                      />
                    </span>
                  </span>
                  <span className={styles.stopLabel}>{getStopLabel(reign)}</span>
                </button>
              );
            })}
          </div>
          </div>
        </div>
      </div>

      {rulerTab && rulerProfile ? (
        <RulerPanel
          reign={activeReign}
          profile={rulerProfile}
          tab={rulerTab}
          onTabChange={setRulerTab}
          contemporaries={activeReign.neighbourFeatureIds
            .map((id) => NEIGHBOUR_LABELS_BY_ID.get(id)?.name)
            .filter((name): name is string => Boolean(name))}
          datedRecords={datedRecords}
          onOpenSite={
            onOpenSite
              ? (id) => {
                  setRulerTab(null);
                  onOpenSite(id);
                }
              : undefined
          }
          onClose={() => setRulerTab(null)}
        />
      ) : null}
    </section>
  );
}

export default ReignTimeline;

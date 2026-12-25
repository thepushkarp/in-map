"use client";

import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import type { ReignId, ReignStop } from "@/data/reigns";
import type { SiteDateInfo } from "@/lib/site-dates";
import styles from "./ReignTimeline.module.css";

export type ReignTimelineProps = {
  reigns: readonly ReignStop[];
  activeReignId: ReignId;
  onSelectReign: (id: ReignId) => void;
  onExpandedChange?: (expanded: boolean) => void;
  siteDates: readonly { id: string; info: SiteDateInfo }[];
  exactCount: number;
  rangeCount: number;
  disabled?: boolean;
};

const TIMELINE_START_YEAR = 319;
const TIMELINE_END_YEAR = 675;
const TIMELINE_SPAN = TIMELINE_END_YEAR - TIMELINE_START_YEAR;
const RANGE_LANE_COUNT = 5;

const CENTURY_MARKS: readonly { year: number; label: string }[] = [
  { year: 319, label: "319 CE" },
  { year: 400, label: "400" },
  { year: 500, label: "500" },
  { year: 600, label: "600" },
  { year: 675, label: "675 CE" },
];

const STOP_SHORT_LABELS: Readonly<Record<ReignId, string>> = {
  all: "All",
  "chandragupta-i": "Chandra I",
  samudragupta: "Samudra",
  "chandragupta-ii": "Chandra II",
  "kumaragupta-i": "Kumara I",
  skandagupta: "Skanda",
  "later-imperial": "Later",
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

type RangeBarDatum = {
  key: string;
  leftPct: number;
  widthPct: number;
  lane: number;
  rangeStart: number;
  rangeEnd: number;
};

type ExactTickDatum = {
  key: string;
  year: number;
  leftPct: number;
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
  siteDates,
  exactCount,
  rangeCount,
  disabled = false,
}: ReignTimelineProps) {
  const drawerId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const [failedCoins, setFailedCoins] = useState<Partial<Record<ReignId, boolean>>>({});
  const stopButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleToggleDrawer = useCallback(() => {
    setIsExpanded((prev) => {
      const next = !prev;
      onExpandedChange?.(next);
      return next;
    });
  }, [onExpandedChange]);

  const handleImageError = useCallback((id: ReignId) => {
    setFailedCoins((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const activeIndex = useMemo(() => {
    const idx = reigns.findIndex((item) => item.id === activeReignId);
    return idx >= 0 ? idx : 0;
  }, [reigns, activeReignId]);

  const activeReign = reigns[activeIndex];

  const { rangeBars, exactTicks } = useMemo(() => {
    const ranges: RangeBarDatum[] = [];
    const exacts: ExactTickDatum[] = [];
    let rangeIndex = 0;

    for (const item of siteDates) {
      const { id, info } = item;
      if (info.isExact && info.exactYears.length > 0) {
        for (const year of info.exactYears) {
          exacts.push({
            key: `${id}-${year}`,
            year,
            leftPct: yearToPercent(year),
          });
        }
      } else {
        const leftPct = yearToPercent(info.rangeStart);
        const rightPct = yearToPercent(info.rangeEnd);
        ranges.push({
          key: id,
          leftPct,
          widthPct: Math.max(1.2, rightPct - leftPct),
          lane: rangeIndex % RANGE_LANE_COUNT,
          rangeStart: info.rangeStart,
          rangeEnd: info.rangeEnd,
        });
        rangeIndex += 1;
      }
    }

    return { rangeBars: ranges, exactTicks: exacts };
  }, [siteDates]);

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

  const handleRibbonClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (disabled || reigns.length === 0) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const clickedYear = Math.round(TIMELINE_START_YEAR + ratio * TIMELINE_SPAN);
      const match = reigns.find(
        (reign) =>
          reign.id !== "all" &&
          clickedYear >= reign.startYear &&
          clickedYear <= reign.endYear,
      );
      if (match) {
        onSelectReign(match.id);
      }
    },
    [disabled, onSelectReign, reigns],
  );

  if (!activeReign) {
    return null;
  }

  const maxIndex = Math.max(1, reigns.length - 1);
  const scrubPercent = (activeIndex / maxIndex) * 100;

  const activeWindowLeft = yearToPercent(activeReign.startYear);
  const activeWindowWidth = Math.max(
    1.6,
    yearToPercent(activeReign.endYear) - activeWindowLeft,
  );

  const rootStyle = {
    "--stop-count": String(reigns.length),
    "--scrub-pct": `${scrubPercent}%`,
    "--reign-fill": activeReign.fillColor,
    "--reign-edge": activeReign.edgeColor,
  } as CSSProperties;

  return (
    <section
      className={styles.root}
      style={rootStyle}
      data-expanded={isExpanded ? "true" : "false"}
      data-disabled={disabled ? "true" : "false"}
      aria-label="Reign timeline"
    >
      {/* Collapsed engraved parchment plate (default on desktop & mobile) */}
      <button
        type="button"
        className={styles.collapsedPill}
        aria-expanded={isExpanded}
        aria-controls={drawerId}
        data-tooltip={`Open reign timeline — ${activeReign.label} (${activeReign.dateRange})`}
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
          <span className={styles.pillTitle}>Reign timeline</span>
          <span className={styles.pillDot} aria-hidden="true">
            ·
          </span>
          <span className={styles.pillActive}>{activeReign.label}</span>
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

      {/* Expanded museum parchment instrument */}
      <div id={drawerId} className={styles.plate}>
        {/* Header: ruler name, date span, collapse chevron */}
        <div className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <h2 className={styles.rulerName}>{activeReign.label}</h2>
            <span className={styles.dateBadge}>{activeReign.dateRange}</span>
          </div>

          <div className={styles.headerActions}>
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
                width="13"
                height="13"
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
          </div>
        </div>

        {/* Concise historical summary */}
        <p className={styles.summary}>{activeReign.summary}</p>

        {/* Chronology ribbon (319–675 CE): faded range bars, active window band, exact gold ticks */}
        <div className={styles.chronologySection}>
          <div
            className={styles.ribbon}
            onClick={handleRibbonClick}
            data-tooltip="319–675 CE site chronology — click along the ribbon to jump to a reign"
          >
            {/* Subtle century gridlines */}
            {CENTURY_MARKS.slice(1, -1).map((mark) => (
              <span
                key={mark.year}
                className={styles.centuryRule}
                style={{ left: `${yearToPercent(mark.year)}%` }}
                aria-hidden="true"
              />
            ))}

            {/* Active reign time window highlight */}
            <span
              className={styles.activeWindow}
              data-all={activeReign.id === "all" ? "true" : "false"}
              style={{
                left: `${activeWindowLeft}%`,
                width: `${activeWindowWidth}%`,
              }}
              aria-hidden="true"
            />

            {/* Faded pale-ochre horizontal bars for date-range sites */}
            {rangeBars.map((bar) => {
              const inReign =
                activeReign.id === "all" ||
                (bar.rangeStart <= activeReign.endYear &&
                  bar.rangeEnd >= activeReign.startYear);
              return (
                <span
                  key={bar.key}
                  className={styles.rangeBar}
                  data-in-reign={inReign ? "true" : "false"}
                  style={{
                    left: `${bar.leftPct}%`,
                    width: `${bar.widthPct}%`,
                    top: `${2 + bar.lane * 2.5}px`,
                  }}
                  aria-hidden="true"
                />
              );
            })}

            {/* Crisp vertical gold ticks for exact-dated inscriptions (371–533 CE) */}
            {exactTicks.map((tick) => {
              const inReign =
                activeReign.id === "all" ||
                (tick.year >= activeReign.startYear && tick.year <= activeReign.endYear);
              return (
                <span
                  key={tick.key}
                  className={styles.exactTick}
                  data-in-reign={inReign ? "true" : "false"}
                  style={{ left: `${tick.leftPct}%` }}
                  aria-hidden="true"
                />
              );
            })}
          </div>

          <div className={styles.ribbonScale} aria-hidden="true">
            {CENTURY_MARKS.map((mark) => (
              <span
                key={mark.year}
                className={styles.scaleMark}
                data-edge={
                  mark.year === TIMELINE_START_YEAR
                    ? "start"
                    : mark.year === TIMELINE_END_YEAR
                      ? "end"
                      : "mid"
                }
                style={{ left: `${yearToPercent(mark.year)}%` }}
              >
                {mark.label}
              </span>
            ))}
          </div>

          <div className={styles.metaRow}>
            <span className={styles.legendNote}>
              <span className={styles.legendGoldTick} aria-hidden="true" />
              Gold ticks: exact years (371–533 CE) · Faded: date ranges
            </span>
            <span className={styles.counts} aria-live="polite">
              <strong>{exactCount}</strong> exact-dated · <strong>{rangeCount}</strong>{" "}
              date-range
            </span>
          </div>
        </div>

        {/* Smooth range scrubber aligned to the reign stops */}
        <div className={styles.scrubberWrap}>
          <div className={styles.scrubberTrack} aria-hidden="true">
            <span className={styles.scrubberFill} />
          </div>
          <input
            type="range"
            className={styles.scrubber}
            min={0}
            max={Math.max(0, reigns.length - 1)}
            step={1}
            value={activeIndex}
            disabled={disabled}
            aria-label="Reign chronology"
            aria-valuetext={`${activeReign.label}, ${activeReign.dateRange}`}
            data-tooltip={`Drag to scrub reigns (${activeReign.label}, ${activeReign.dateRange})`}
            onChange={(event) => {
              const nextIdx = Number.parseInt(event.target.value, 10);
              const nextReign = reigns[nextIdx];
              if (nextReign && !disabled) {
                onSelectReign(nextReign.id);
              }
            }}
          />
        </div>

        {/* Gold dinar coin stops */}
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
    </section>
  );
}

export default ReignTimeline;

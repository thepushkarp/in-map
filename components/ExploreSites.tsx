"use client";

import { useId, type Ref } from "react";
import { MotifCanvas } from "@/components/MotifCanvas";
import type { CatalogueEntry } from "@/lib/catalogue";
import {
  MOTIF_FAMILIES,
  type MotifFamily,
  type PeriodBucket,
  type PeriodFilter,
} from "@/lib/motif-families";
import styles from "./ExploreSites.module.css";

const MOTIF_ICON_SIZE = 50;

const PERIOD_OPTIONS: readonly {
  readonly id: PeriodBucket;
  readonly label: string;
  readonly swatchClass: string;
  readonly activeTip: string;
  readonly inactiveTip: string;
}[] = [
  {
    id: "gupta",
    label: "Gupta",
    swatchClass: styles.swatchGupta,
    activeTip: "Showing Gupta-period sites — click to show all periods",
    inactiveTip: "Filter to Gupta-period sites",
  },
  {
    id: "regional",
    label: "Regional",
    swatchClass: styles.swatchRegional,
    activeTip:
      "Contemporary regional dynasties (Vakataka, Aulikara, Licchavi, Western Kshatrapa…) — active, click to show all periods",
    inactiveTip:
      "Contemporary regional dynasties (Vakataka, Aulikara, Licchavi, Western Kshatrapa…)",
  },
  {
    id: "later",
    label: "Post-Gupta",
    swatchClass: styles.swatchLater,
    activeTip:
      "Post-Gupta & later sites (Later Gupta, Dakshina Kosala, Pala, Pratihara, Shailodbhava…) — active, click to show all periods",
    inactiveTip:
      "Post-Gupta & later sites (Later Gupta, Dakshina Kosala, Pala, Pratihara, Shailodbhava…)",
  },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: Ref<HTMLButtonElement>;
  selected: readonly MotifFamily[];
  onToggle: (id: MotifFamily) => void;
  period: PeriodFilter;
  onPeriodToggle: (id: PeriodBucket) => void;
  familyCounts?: Readonly<Record<MotifFamily, number>>;
  periodCounts?: Readonly<Record<PeriodBucket, number>>;
  total: number;
  locationCount?: number;
  count: number;
  filteredSites?: readonly CatalogueEntry[];
  onSelectSite?: (id: string) => void;
  onReset: () => void;
};

function periodLabel(period: PeriodFilter): string | null {
  if (period === "gupta") return "Gupta";
  if (period === "regional") return "Regional";
  if (period === "later") return "Post-Gupta";
  return null;
}

function summarizeActiveFilters(
  selected: readonly MotifFamily[],
  period: PeriodFilter,
): { compact: string; full: string } {
  const familyLabels = MOTIF_FAMILIES.filter((family) => selected.includes(family.id)).map(
    (family) => family.label,
  );
  const pLabel = periodLabel(period);

  const compactFamily =
    familyLabels.length > 1 ? `${familyLabels.length} types` : (familyLabels[0] ?? "");

  const compact = [compactFamily, pLabel].filter(Boolean).join(" · ");
  const full = [familyLabels.join(", "), pLabel].filter(Boolean).join(" · ");

  return { compact, full };
}

export default function ExploreSites({
  open,
  onOpenChange,
  triggerRef,
  selected,
  onToggle,
  period,
  onPeriodToggle,
  familyCounts,
  periodCounts,
  total,
  locationCount,
  count,
  filteredSites,
  onSelectSite,
  onReset,
}: Props) {
  const panelId = useId();
  const hasActiveFilters = selected.length > 0 || period !== "all";
  const isEmptyMatch = hasActiveFilters && count === 0;
  const summary = hasActiveFilters ? summarizeActiveFilters(selected, period) : null;
  const siteWord = total === 1 ? "monument" : "monuments";

  const triggerTooltip = open
    ? "Close site filters"
    : hasActiveFilters && summary
      ? `Filter sites — ${summary.full} (${count} of ${total} ${siteWord})`
      : `Filter ${total} atlas ${siteWord} by monument type or period`;

  return (
    <div className={styles.root}>
      <div className={styles.bar} data-open={open} data-active={hasActiveFilters}>
        <button
          ref={triggerRef}
          type="button"
          className={styles.trigger}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          data-tooltip={triggerTooltip}
          onClick={() => onOpenChange(!open)}
        >
          <span className={styles.triggerMain}>
            <svg
              className={styles.triggerIcon}
              viewBox="0 0 18 18"
              width="15"
              height="15"
              aria-hidden="true"
            >
              <path
                d="M9 2.2 14.8 6.8H3.2L9 2.2Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M5 6.8v6.8M9 6.8v6.8M13 6.8v6.8"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
              <path
                d="M2.6 15h12.8"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
            <span className={styles.triggerLabel}>
              Filter<span className={styles.triggerLabelExtra}> sites</span>
            </span>
            <span
              className={styles.triggerCount}
              data-active={hasActiveFilters}
              data-empty={isEmptyMatch}
            >
              {hasActiveFilters ? `(${count}/${total})` : `(${total})`}
            </span>
            <svg
              className={styles.chevron}
              data-open={open}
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
          </span>

          {!open && summary?.compact ? (
            <span className={styles.collapsedSummary}>{summary.compact}</span>
          ) : null}
        </button>

        {!open && hasActiveFilters ? (
          <button
            type="button"
            className={styles.quickReset}
            aria-label="Reset site filters"
            data-tooltip="Clear all active site filters"
            onClick={onReset}
          >
            Reset
          </button>
        ) : null}
      </div>

      {open ? (
        <div id={panelId} className={styles.panel} role="region" aria-label="Explore sites">
          <div
            className={styles.motifGrid}
            role="group"
            aria-label="Monument types"
            data-has-selection={selected.length > 0}
          >
            {MOTIF_FAMILIES.map((family) => {
              const active = selected.includes(family.id);
              const familyCount = familyCounts?.[family.id];
              const tip = family.hint
                ? active
                  ? `${family.hint} — active, click to remove`
                  : family.hint
                : active
                  ? `Remove ${family.label} filter`
                  : `Filter by ${family.label}`;

              const isDisabled = familyCount === 0 && !active;

              return (
                <button
                  key={family.id}
                  type="button"
                  className={styles.motifButton}
                  aria-pressed={active}
                  disabled={isDisabled}
                  data-tooltip={isDisabled ? `No ${family.label.toLowerCase()} in current period` : tip}
                  onClick={() => onToggle(family.id)}
                >
                  {active ? <span className={styles.motifMark} aria-hidden="true" /> : null}
                  <span className={styles.motifArt} aria-hidden="true">
                    <MotifCanvas motif={family.icon} size={MOTIF_ICON_SIZE} />
                  </span>
                  <span className={styles.motifLabel}>{family.label}</span>
                  {familyCount !== undefined ? (
                    <span className={styles.motifCount} data-empty={familyCount === 0}>
                      {familyCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className={styles.divider} aria-hidden="true">
            <span className={styles.dividerGem} />
          </div>

          <span className={styles.sectionEyebrow}>Patronage &amp; era</span>
          <div className={styles.periodGroup} role="group" aria-label="Patronage and era">
            {PERIOD_OPTIONS.map((option) => {
              const active = period === option.id;
              const periodCount = periodCounts?.[option.id];
              return (
                <button
                  key={option.id}
                  type="button"
                  className={styles.periodButton}
                  data-period={option.id}
                  aria-pressed={active}
                  data-tooltip={active ? option.activeTip : option.inactiveTip}
                  onClick={() => onPeriodToggle(option.id)}
                >
                  <span
                    className={`${styles.periodSwatch} ${option.swatchClass}`}
                    aria-hidden="true"
                  />
                  <span>{option.label}</span>
                  {periodCount !== undefined ? (
                    <span className={styles.periodCount} data-empty={periodCount === 0}>
                      {periodCount}
                    </span>
                  ) : null}
                  {active ? (
                    <span className={styles.periodCheck} aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className={styles.legendSection} aria-label="Map symbols">
            <span className={styles.legendHeading}>Map symbols</span>
            <ul className={styles.legendRow}>
              <li
                className={styles.legendItem}
                data-tooltip="Imperial capital (e.g. Pataliputra)"
              >
                <svg
                  className={styles.legendGlyph}
                  viewBox="0 0 18 18"
                  width="15"
                  height="15"
                  aria-hidden="true"
                >
                  <circle
                    cx="9"
                    cy="9"
                    r="6.9"
                    fill="var(--paper)"
                    stroke="var(--ink)"
                    strokeWidth="1.2"
                  />
                  <circle
                    cx="9"
                    cy="9"
                    r="4.7"
                    fill="none"
                    stroke="var(--gold-rosette)"
                    strokeWidth="1.35"
                  />
                  <rect x="7.1" y="7.1" width="3.8" height="3.8" rx="0.4" fill="var(--ink)" />
                </svg>
                <span>Capital</span>
              </li>
              <li
                className={styles.legendItem}
                data-tooltip="Ancient city or regional centre"
              >
                <svg
                  className={styles.legendGlyph}
                  viewBox="0 0 18 18"
                  width="15"
                  height="15"
                  aria-hidden="true"
                >
                  <circle
                    cx="9"
                    cy="9"
                    r="6.1"
                    fill="var(--paper)"
                    stroke="var(--ink)"
                    strokeWidth="1.15"
                  />
                  <circle
                    cx="9"
                    cy="9"
                    r="3.8"
                    fill="none"
                    stroke="var(--ink-secondary)"
                    strokeWidth="0.9"
                  />
                  <circle cx="9" cy="9" r="1.75" fill="var(--brass)" />
                </svg>
                <span>Ancient city</span>
              </li>
              <li
                className={styles.legendItem}
                data-tooltip="Approximate locality — exact monument footprint unconfirmed"
              >
                <svg
                  className={styles.legendGlyph}
                  viewBox="0 0 20 18"
                  width="17"
                  height="15"
                  aria-hidden="true"
                >
                  <ellipse
                    cx="10"
                    cy="9"
                    rx="7.8"
                    ry="5.1"
                    fill="color-mix(in srgb, var(--brass) 16%, transparent)"
                    stroke="var(--brass)"
                    strokeWidth="1.35"
                    strokeDasharray="2.8 2"
                  />
                </svg>
                <span>Approx. locality</span>
              </li>
              <li
                className={styles.legendItem}
                data-tooltip="Grouped nearby locations — click to zoom in and expand"
              >
                <svg
                  className={styles.legendGlyph}
                  viewBox="0 0 18 18"
                  width="15"
                  height="15"
                  aria-hidden="true"
                >
                  <circle
                    cx="9"
                    cy="9"
                    r="7"
                    fill="var(--paper)"
                    stroke="var(--geru)"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M 9 2 A 7 7 0 0 1 16 9"
                    fill="none"
                    stroke="var(--regional)"
                    strokeWidth="1.7"
                  />
                  <text
                    x="9"
                    y="11.6"
                    textAnchor="middle"
                    fontSize="7.4"
                    fontWeight="700"
                    fill="var(--ink)"
                  >
                    5
                  </text>
                </svg>
                <span>Cluster seal</span>
              </li>
              <li
                className={styles.legendItem}
                data-tooltip="Dated inscription record in the selected reign (faded icons mark estimated ranges)"
              >
                <span className={styles.legendYearPill} aria-hidden="true">
                  401 CE
                </span>
                <span>Dated record</span>
              </li>
            </ul>
          </div>

          {isEmptyMatch ? (
            <div className={styles.emptyNotice} role="status" aria-live="polite">
              <div className={styles.emptyCopy}>
                <span className={styles.emptyTitle}>No monuments match these filters</span>
                <span className={styles.emptyCount}>
                  0 of {total} {siteWord}
                </span>
              </div>
              <button
                type="button"
                className={styles.resetButton}
                aria-label="Reset all site filters"
                data-tooltip="Clear all monument type and period filters"
                onClick={onReset}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className={styles.statusRow}>
              <p className={styles.statusCount} role="status" aria-live="polite">
                {hasActiveFilters ? (
                  <>
                    Showing <strong>{count}</strong> of {total} {siteWord}
                  </>
                ) : (
                  <>
                    Showing all <strong>{total}</strong> {siteWord}
                    {locationCount ? ` (${locationCount} locations)` : ""}
                  </>
                )}
              </p>

              {hasActiveFilters ? (
                <button
                  type="button"
                  className={styles.resetButton}
                  aria-label="Reset all site filters"
                  data-tooltip="Clear all monument type and period filters"
                  onClick={onReset}
                >
                  Reset
                </button>
              ) : null}
            </div>
          )}

          {filteredSites && filteredSites.length > 0 && onSelectSite ? (
            <details className={styles.browseBox}>
              <summary className={styles.browseSummary}>
                Browse matching monuments ({filteredSites.length})
              </summary>
              <ul className={styles.browseList} aria-label="Filtered monuments">
                {filteredSites.map((site) => (
                  <li key={site.id}>
                    <button
                      type="button"
                      className={styles.browseItem}
                      data-no-tooltip="true"
                      onClick={() => {
                        onOpenChange(false);
                        onSelectSite(site.id);
                      }}
                    >
                      <span className={styles.browseItemName}>{site.name}</span>
                      <span className={styles.browseItemMeta}>{site.dating}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

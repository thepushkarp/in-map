"use client";

import { useId, type Ref } from "react";
import { MotifCanvas } from "@/components/MotifCanvas";
import { MOTIF_FAMILIES, type MotifFamily, type PeriodFilter } from "@/lib/motif-families";
import styles from "./ExploreSites.module.css";

const MOTIF_ICON_SIZE = 50;

const PERIOD_OPTIONS = [
  {
    id: "gupta",
    label: "Gupta",
    swatchClass: styles.swatchGupta,
    activeTip: "Showing Gupta-period sites — click to show all periods",
    inactiveTip: "Filter to Gupta-period sites",
  },
  {
    id: "regional",
    label: "Regional / later",
    swatchClass: styles.swatchRegional,
    activeTip: "Showing regional and later sites — click to show all periods",
    inactiveTip: "Filter to regional and later sites",
  },
] as const;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: Ref<HTMLButtonElement>;
  selected: readonly MotifFamily[];
  onToggle: (id: MotifFamily) => void;
  period: PeriodFilter;
  onPeriodToggle: (id: "gupta" | "regional") => void;
  total: number;
  count: number;
  onReset: () => void;
};

function periodLabel(period: PeriodFilter): string | null {
  if (period === "gupta") return "Gupta";
  if (period === "regional") return "Regional / later";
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
  total,
  count,
  onReset,
}: Props) {
  const panelId = useId();
  const hasActiveFilters = selected.length > 0 || period !== "all";
  const isEmptyMatch = hasActiveFilters && count === 0;
  const summary = hasActiveFilters ? summarizeActiveFilters(selected, period) : null;
  const siteWord = total === 1 ? "site" : "sites";

  const triggerTooltip = open
    ? "Close site explorer"
    : hasActiveFilters && summary
      ? `Open site explorer — ${summary.full} (${count} of ${total} ${siteWord})`
      : `Explore and filter ${total} atlas ${siteWord} by monument type or period`;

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
            <span className={styles.triggerLabel}>Explore sites</span>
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
              const tip = family.hint
                ? active
                  ? `${family.hint} — active, click to remove`
                  : family.hint
                : active
                  ? `Remove ${family.label} filter`
                  : `Filter by ${family.label}`;

              return (
                <button
                  key={family.id}
                  type="button"
                  className={styles.motifButton}
                  aria-pressed={active}
                  data-tooltip={tip}
                  onClick={() => onToggle(family.id)}
                >
                  {active ? <span className={styles.motifMark} aria-hidden="true" /> : null}
                  <span className={styles.motifArt} aria-hidden="true">
                    <MotifCanvas motif={family.icon} size={MOTIF_ICON_SIZE} />
                  </span>
                  <span className={styles.motifLabel}>{family.label}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.divider} aria-hidden="true">
            <span className={styles.dividerGem} />
          </div>

          <div className={styles.periodGroup} role="group" aria-label="Historical period">
            {PERIOD_OPTIONS.map((option) => {
              const active = period === option.id;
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
                  {active ? (
                    <span className={styles.periodCheck} aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {isEmptyMatch ? (
            <div className={styles.emptyNotice} role="status" aria-live="polite">
              <div className={styles.emptyCopy}>
                <span className={styles.emptyTitle}>No sites match these filters</span>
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
        </div>
      ) : null}
    </div>
  );
}

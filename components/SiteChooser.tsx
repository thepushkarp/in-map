"use client";

import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { CatalogueEntry, SiteGroup } from "@/lib/catalogue";
import { clampPopoverPosition, type SafeInsets, type ViewportSize } from "@/lib/hits";
import {
  FAMILY_SINGULAR_LABEL,
  familyForEntry,
  familyForLegacyCategory,
} from "@/lib/motif-families";
import SiteCategoryIcon from "./SiteCategoryIcon";
import styles from "./SiteChooser.module.css";

const APPROX_CHOOSER_WIDTH = 268;
const APPROX_HEADER_HEIGHT = 42;
const APPROX_ROW_HEIGHT = 46;
const MAX_CHOOSER_HEIGHT = 260;

type Props = {
  candidates: readonly SiteGroup[];
  sitesById: ReadonlyMap<string, CatalogueEntry>;
  anchor: { x: number; y: number };
  viewport: ViewportSize;
  safeInsets: SafeInsets;
  onSelect: (group: SiteGroup) => void;
  onClose: () => void;
};

/**
 * Compact, keyboard-accessible chooser shown when multiple nearby sites still overlap at max zoom.
 * Lists candidate locations in nearest-first order without arbitrary auto-selection or count badges.
 */
export default function SiteChooser({
  candidates,
  sitesById,
  anchor,
  viewport,
  safeInsets,
  onSelect,
  onClose,
}: Props) {
  const titleId = useId();
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    optionRefs.current[0]?.focus();
  }, [candidates]);

  const approxHeight = Math.min(
    MAX_CHOOSER_HEIGHT,
    APPROX_HEADER_HEIGHT + candidates.length * APPROX_ROW_HEIGHT + 8,
  );
  const { left, top } = clampPopoverPosition(
    anchor,
    { width: Math.min(APPROX_CHOOSER_WIDTH, Math.max(180, viewport.width - 24)), height: approxHeight },
    viewport,
    safeInsets,
  );

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }

    const total = candidates.length;
    if (total === 0) return;

    const currentIndex = optionRefs.current.findIndex((el) => el === document.activeElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = currentIndex < 0 ? 0 : (currentIndex + 1) % total;
      optionRefs.current[next]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = currentIndex <= 0 ? total - 1 : currentIndex - 1;
      optionRefs.current[prev]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      optionRefs.current[total - 1]?.focus();
    }
  };

  return (
    <div
      role="dialog"
      aria-labelledby={titleId}
      className={styles.chooser}
      style={{ left, top }}
      onKeyDown={handleKeyDown}
    >
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          Choose a site
        </h2>
        <button
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label="Close site chooser"
          data-tooltip="Close site chooser (Esc)"
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
          </svg>
        </button>
      </div>

      <ul className={styles.list}>
        {candidates.map((group, index) => {
          const primaryEntry = sitesById.get(group.entryIds[0]);
          const groupFamily = primaryEntry
            ? familyForEntry(primaryEntry)
            : familyForLegacyCategory(group.category);
          const metaParts: string[] = [FAMILY_SINGULAR_LABEL[groupFamily]];
          if (group.periodBucket === "regional") metaParts.push("Regional");
          else if (group.periodBucket === "later") metaParts.push("Later / post-imperial");
          if (group.isApproximate) metaParts.push("Approx. locality");

          const tooltip =
            group.entryIds.length > 1
              ? `Inspect ${group.label} (${group.entryIds.length} entries)`
              : `Inspect ${group.label}`;

          return (
            <li key={group.id} className={styles.item}>
              <button
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                type="button"
                className={styles.option}
                data-tooltip={tooltip}
                onClick={() => onSelect(group)}
              >
                <SiteCategoryIcon
                  family={groupFamily}
                  variant={group.periodBucket}
                  size={20}
                  className={styles.icon}
                />
                <span className={styles.text}>
                  <span className={styles.label}>{group.label}</span>
                  <span className={styles.meta}>{metaParts.join(" · ")}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

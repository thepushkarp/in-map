"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  GROUP_TAB_LABELS,
  SECTIONS_BY_ID,
  SITES,
  hasDisclaimer,
  type CatalogueEntry,
} from "@/data/sites";
import { SOURCES_BY_CODE } from "@/data/sources";
import { categoryForEntry } from "@/lib/site-icons";
import SiteCategoryIcon from "./SiteCategoryIcon";
import styles from "./PlacePanel.module.css";

type Props = {
  /** The selected catalogue entry; the panel is closed when null. */
  entry: CatalogueEntry | null;
  /** Co-located entries at the same map coordinate (when > 1). */
  siblings: readonly CatalogueEntry[];
  /** Label for the shared complex when `siblings.length > 1`. */
  groupLabel: string | null;
  /** When true on entry change (e.g. rolling Visit a random site), keep keyboard focus on the trigger button. */
  preserveFocusRef?: MutableRefObject<boolean>;
  onSelectEntry: (id: string) => void;
  onPrevEntry: () => void;
  onNextEntry: () => void;
  onSheetExpandChange?: (expanded: boolean) => void;
  onClose: () => void;
};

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

export default function PlacePanel({
  entry,
  siblings,
  groupLabel,
  preserveFocusRef,
  onSelectEntry,
  onPrevEntry,
  onNextEntry,
  onSheetExpandChange,
  onClose,
}: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousId = useRef(entry?.id ?? null);

  // Keep rendering the last entry while the panel slides out, so its content does not vanish
  // before the drawer leaves the screen.
  const [shown, setShown] = useState(entry);
  const [shownSiblings, setShownSiblings] = useState(siblings);
  const [shownGroupLabel, setShownGroupLabel] = useState(groupLabel);
  const [expanded, setExpanded] = useState(false);
  if (entry && entry !== shown) {
    setShown(entry);
    setShownSiblings(siblings);
    setShownGroupLabel(groupLabel);
  }
  if (!entry && expanded) setExpanded(false);

  function toggleExpanded() {
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);
    onSheetExpandChange?.(nextExpanded);
  }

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

  const section = shown ? SECTIONS_BY_ID.get(shown.section) : null;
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
  const entryCategory = shown ? categoryForEntry(shown.id) : null;
  const entryVariant = shown?.factCheck.commissionLabel ? "regional" : "gupta";

  return (
    <section
      ref={panelRef}
      className={styles.panel}
      data-open={entry !== null}
      data-expanded={expanded}
      inert={entry === null}
      aria-label="Site details"
    >
      {shown ? (
        <header className={styles.panelHeader}>
          <nav className={styles.navigation} aria-label="Catalogue navigation">
            <button type="button" className={styles.iconButton} onClick={onPrevEntry} aria-label="Previous site">
              <span aria-hidden="true">←</span>
            </button>
            <span className={styles.position}>{shown.id} / {SITES.length}</span>
            <button type="button" className={styles.iconButton} onClick={onNextEntry} aria-label="Next site">
              <span aria-hidden="true">→</span>
            </button>
          </nav>
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.iconButton} ${styles.expand}`}
              aria-expanded={expanded}
              aria-label={expanded ? "Collapse details" : "Expand details"}
              onClick={toggleExpanded}
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path d="m5 12 5-5 5 5" stroke="currentColor" strokeWidth="1.8" fill="none" />
              </svg>
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={onClose}
              aria-label={`Close ${shown.name}`}
              title="Close site details"
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" fill="none" />
              </svg>
            </button>
          </div>
        </header>
      ) : null}
      {shown ? (
        // Keyed by entry id so each selection resets scroll position to the top.
        <div key={shown.id} className={styles.scroll}>
          <article>
            <div className={styles.eyebrow}>
              <span className={styles.entryNo}>#{shown.id}</span>
              {section ? <span>· {section.shortLabel}</span> : null}
              {shown.factCheck.commissionLabel ? (
                <span className={styles.commissionBadge}>{shown.factCheck.commissionLabel}</span>
              ) : null}
            </div>

            <div className={styles.titleRow}>
              {entryCategory ? (
                <SiteCategoryIcon
                  category={entryCategory}
                  variant={entryVariant}
                  size={28}
                  className={styles.titleIcon}
                  decorative={false}
                />
              ) : null}
              <h2 ref={headingRef} tabIndex={-1} className={styles.name}>
                {shown.name}
              </h2>
            </div>

            <p className={styles.location}>
              {shown.location}
              {shown.approximateLocation ? <span className={styles.approximate}>Approximate locality</span> : null}
            </p>

            {mapsUrl ? (
              <p className={styles.mapLink}>
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                  Open in Google Maps ↗
                </a>
              </p>
            ) : null}

            {shownSiblings.length > 1 ? (
              <details className={styles.complexDisclosure}>
                <summary>{shownGroupLabel ?? "Same location"} · {shownSiblings.length} entries</summary>
                <ul className={styles.complexList}>
                  {shownSiblings.map((sib) => (
                    <li key={sib.id}>
                      <button
                        type="button"
                        aria-current={sib.id === shown.id ? "true" : undefined}
                        onClick={() => onSelectEntry(sib.id)}
                      >
                        {GROUP_TAB_LABELS[sib.id] ?? sib.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            {shown.image ? (
              <figure className={styles.figure}>
                <Image
                  src={shown.image.src}
                  alt={shown.image.caption || shown.name}
                  width={shown.image.width}
                  height={shown.image.height}
                  sizes="(max-width: 859px) 100vw, 340px"
                  loading="eager"
                  className={styles.photo}
                />
                <figcaption className={styles.figcaption}>
                  {shown.image.caption ? <span className={styles.caption}>{shown.image.caption}</span> : null}
                  <span className={styles.credit}>
                    {shown.image.creditUrl ? (
                      <a href={shown.image.creditUrl} target="_blank" rel="noopener noreferrer">
                        {shown.image.credit}
                      </a>
                    ) : (
                      shown.image.credit
                    )}
                    {" · "}
                    {shown.image.licenceUrl ? (
                      <a href={shown.image.licenceUrl} target="_blank" rel="noopener noreferrer">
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
                  <a href={shown.illustrationDoc.url} target="_blank" rel="noopener noreferrer">
                    {shown.illustrationDoc.label} ↗
                  </a>
                ) : (
                  shown.illustrationDoc.label
                )}
              </p>
            ) : shown.excludedImageNotice ? (
              <p className={styles.docNote}>{shown.excludedImageNotice}</p>
            ) : null}

            <dl className={styles.metaList}>
              <div>
                <dt>Dating</dt>
                <dd>{shown.dating}</dd>
              </div>
              <div>
                <dt>Patron or builder</dt>
                <dd>{shown.patron}</dd>
              </div>
            </dl>

            <p className={styles.body}>{shown.description}</p>

            <details className={styles.sources}>
              <summary>
                Sources ({shown.sources.length}){" "}
                <span className={styles.sourceCodes}>
                  {shown.sources.map((s) => s.code).join(" · ")}
                </span>
              </summary>
              <div className={styles.coords}>
                {mapsUrl ? (
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer">Open in Google Maps ↗</a>
                ) : null}
                {shown.coordinateDisplay ? <span>{shown.coordinateDisplay}</span> : null}
                {shown.coordinateSourceUrl ? (
                  <a href={shown.coordinateSourceUrl} target="_blank" rel="noopener noreferrer">
                    {shown.coordinateNote}
                  </a>
                ) : (
                  <span>{shown.coordinateNote}</span>
                )}
              </div>
              <ul className={styles.sourceList}>
                {shown.sources.map((src, idx) => {
                  const ref = SOURCES_BY_CODE.get(src.code);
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
                            <a href={citationUrl} target="_blank" rel="noopener noreferrer">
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
    </section>
  );
}

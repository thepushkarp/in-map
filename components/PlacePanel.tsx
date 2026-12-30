"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type RefObject,
} from "react";
import { MotifCanvas } from "@/components/MotifCanvas";
import {
  hasDisclaimer,
  type CatalogueEntry,
  type SectionInfo,
  type SiteImage,
  type SitePhotoId,
  type SourceReference,
} from "@/lib/catalogue";
import { isDesktopWidth } from "@/lib/camera";
import { REIGNS } from "@/data/reigns";
import {
  FAMILY_SINGULAR_LABEL,
  familiesForEntry,
  familyForEntry,
  periodBucketForEntry,
  type MotifFamily,
} from "@/lib/motif-families";
import { resolveMotif } from "@/lib/motifs";
import { parseSiteDate, reignAttributionLabel } from "@/lib/site-dates";
import PhotoLightbox, { type LightboxPhoto } from "./PhotoLightbox";
import SiteCategoryIcon from "./SiteCategoryIcon";
import { isSiteSaved, toggleSavedSite } from "@/lib/reader-lists";
import styles from "./PlacePanel.module.css";

const CompareDialog = dynamic(() => import("./CompareDialog"), { ssr: false });

export type SheetMetrics = {
  heightCss: string | null;
  dragging: boolean;
  coversControls: boolean;
};

type Props = {
  /** The selected catalogue entry; the showcase modal is closed when null. */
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
  preserveFocusRef?: MutableRefObject<boolean>;
  returnFocusToRef?: RefObject<HTMLElement | null>;
  onSelectEntry: (id: string) => void;
  onPrevEntry: () => void;
  onNextEntry: () => void;
  onSheetMetricsChange?: (metrics: SheetMetrics) => void;
  /** Every entry of the atlas, for choosing a second monument to compare with. */
  allSites?: readonly CatalogueEntry[];
  onClose: () => void;
};

const ELLIPSIS_END_RE = /(?:\u2026|\.{3})$/;
const AWKWARD_REMAINDER_START_RE = /^(?:and|or|near|at|in|of|&)\b/i;

const DATE_BAR_START = 319;
const DATE_BAR_END = 675;
const DATE_BAR_SPAN = DATE_BAR_END - DATE_BAR_START;
const DATE_BAR_TICKS = [400, 500, 600] as const;

function dateBarPercent(year: number): number {
  const clamped = Math.min(DATE_BAR_END, Math.max(DATE_BAR_START, year));
  return ((clamped - DATE_BAR_START) / DATE_BAR_SPAN) * 100;
}

const FAMILY_ACCENT: Record<MotifFamily, string> = {
  temples: "#B44225",
  caves: "#255E6F",
  stupas: "#9A6222",
  monasteries: "#6E4B32",
  pillars: "#55606C",
  inscriptions: "#7D5411",
  remains: "#3F6338",
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], summary, input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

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

type DisclaimerTone = "error" | "questionable" | "minor";

function disclaimerTone(entry: CatalogueEntry): DisclaimerTone {
  const fc = entry.factCheck;
  if (fc.verdict === "error" || fc.errorCorrection) return "error";
  if (fc.verdict === "questionable" || fc.commissionNote) return "questionable";
  return "minor";
}

function disclaimerTitle(entry: CatalogueEntry, tone: DisclaimerTone): string {
  if (entry.factCheck.errorCorrection) return "Fact-check correction";
  if (tone === "questionable") return "Attribution & period note";
  return "Catalogue caveat";
}

function formatSectionBadge(section: SectionInfo): { label: string; tooltip?: string } {
  if (section.id === 1) {
    return {
      label: "Gupta heritage canon",
      tooltip: "Part of India’s 20-monument UNESCO Gupta temples heritage & tentative list",
    };
  }
  return { label: section.shortLabel };
}

function summarizePrimarySource(
  entry: CatalogueEntry,
  sourcesByCode: ReadonlyMap<string, SourceReference>,
): string {
  const first = entry.sources[0];
  if (!first) return "";
  const citation = sourcesByCode.get(first.code)?.citation?.trim();
  if (!citation) return entry.sources.map((s) => s.code).join(" · ");
  const lead = citation.split(/\.\s+/)[0] ?? citation;
  const trimmed = lead.length > 34 ? `${lead.slice(0, 33).trimEnd()}…` : lead;
  return entry.sources.length > 1 ? `${trimmed} +${entry.sources.length - 1}` : trimmed;
}

/** Keeps a monument in the reader's saved list (this browser only). */
function SaveSiteButton({ id, name }: { id: string; name: string }) {
  const [saved, setSaved] = useState(() => isSiteSaved(id));
  return (
    <button
      type="button"
      className={styles.saveBtn}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from saved` : `Save ${name}`}
      data-tooltip={saved ? "Saved. Press to remove" : "Save this monument"}
      onClick={() => setSaved(toggleSavedSite(id))}
    >
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
        <path
          d="M5.5 3.5h9v13l-4.5-3-4.5 3v-13Z"
          fill={saved ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      <span>{saved ? "Saved" : "Save"}</span>
    </button>
  );
}

const LABELLED_PARAGRAPHS = [
  "What survives",
  "Look closely",
  "What the inscription says",
  "Why it matters",
] as const;

type NarrativeBlock = { label: (typeof LABELLED_PARAGRAPHS)[number] | null; text: string };

/** Splits a description into its opening text and its labelled closing paragraphs. */
export function narrativeBlocks(paragraphs: readonly string[]): NarrativeBlock[] {
  return paragraphs.map((para) => {
    const label = LABELLED_PARAGRAPHS.find((name) => para.startsWith(`${name}:`));
    return label
      ? { label, text: para.slice(label.length + 1).trim() }
      : { label: null, text: para };
  });
}

/** One large photograph at a time, with arrows and a counter when the entry has several. */
function PhotoCarousel({
  photos,
  siteName,
  onInspect,
}: {
  photos: readonly { id: SitePhotoId; role: string; photo: SiteImage }[];
  siteName: string;
  onInspect: (id: SitePhotoId, trigger: HTMLButtonElement | null) => void;
}) {
  const [index, setIndex] = useState(0);
  const current = photos[index] ?? photos[0];
  const step = (delta: number) =>
    setIndex((value) => (value + delta + photos.length) % photos.length);

  return (
    <div className={styles.carousel} role="group" aria-label="Photographs">
      <GalleryPlate
        key={current.id}
        photo={current.photo}
        id={current.id}
        siteName={siteName}
        roleLabel={current.role}
        indexLabel={`${index + 1} / ${photos.length}`}
        onInspect={onInspect}
      />
      <button
        type="button"
        className={styles.carouselPrev}
        aria-label="Previous photograph"
        onClick={() => step(-1)}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="M12.5 4.8 7.3 10l5.2 5.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        className={styles.carouselNext}
        aria-label="Next photograph"
        onClick={() => step(1)}
      >
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
          <path d="m7.5 4.8 5.2 5.2-5.2 5.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

function GalleryPlate({
  photo,
  id,
  siteName,
  roleLabel,
  indexLabel,
  onInspect,
}: {
  photo: SiteImage;
  id: SitePhotoId;
  siteName: string;
  roleLabel: string;
  indexLabel?: string;
  onInspect: (id: SitePhotoId, trigger: HTMLButtonElement | null) => void;
}) {
  const isPortrait = photo.height > photo.width;

  return (
    <figure className={styles.plate} data-orientation={isPortrait ? "portrait" : "landscape"}>
      <button
        type="button"
        className={styles.plateTrigger}
        aria-label={`Inspect ${roleLabel.toLowerCase()}: ${photo.caption || siteName}`}
        data-tooltip="Click to zoom full-resolution photograph"
        onClick={(e) => onInspect(id, e.currentTarget)}
      >
        <Image
          src={photo.src}
          alt={photo.caption || `${siteName} — ${roleLabel}`}
          width={photo.width}
          height={photo.height}
          sizes={`${isPortrait ? "auto, " : ""}(max-width: 859px) calc(100vw - 28px), 440px`}
          loading={isPortrait ? "lazy" : "eager"}
          className={isPortrait ? styles.plateImagePortrait : styles.plateImage}
        />
        {indexLabel ? (
          <span className={styles.plateIndexBadge} aria-hidden="true">
            {indexLabel}
          </span>
        ) : null}
        <span className={styles.plateInspectBadge} aria-hidden="true">
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
            <circle cx="7" cy="7" r="4.8" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.6 10.6 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          Inspect
        </span>
      </button>
      <figcaption className={styles.plateCaptionBar}>
        {photo.caption ? <span className={styles.plateCaption}>{photo.caption}</span> : null}
        <span className={styles.plateCredit}>
          {photo.date ? `${photo.date} · ` : ""}
          {photo.creditUrl ? (
            <a
              href={photo.creditUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-tooltip={`Source: ${photo.credit}`}
            >
              {photo.credit}
            </a>
          ) : (
            photo.credit
          )}
          {" · "}
          {photo.licenceUrl ? (
            <a
              href={photo.licenceUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-tooltip={`Licence: ${photo.licence}`}
            >
              {photo.licence}
            </a>
          ) : (
            photo.licence
          )}
        </span>
      </figcaption>
    </figure>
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
  returnFocusToRef,
  onSelectEntry,
  onPrevEntry,
  onNextEntry,
  onSheetMetricsChange,
  allSites,
  onClose,
}: Props) {
  const modalRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeComplexPillRef = useRef<HTMLButtonElement | null>(null);
  const inscriptionCardRef = useRef<HTMLElement | null>(null);
  const inscriptionDetailsRef = useRef<HTMLDetailsElement | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const previousId = useRef(entry?.id ?? null);
  const pointerDownOnBackdropRef = useRef(false);
  const lightboxTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [shown, setShown] = useState(entry);
  const [shownSiblings, setShownSiblings] = useState(siblings);
  const [shownGroupLabel, setShownGroupLabel] = useState(groupLabel);
  const [shownIndex, setShownIndex] = useState(currentIndex);
  const [lightboxPhotoId, setLightboxPhotoId] = useState<SitePhotoId | null>(null);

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
  if (entry === null && lightboxPhotoId !== null) {
    setLightboxPhotoId(null);
  }

  // Inform AtlasMap about whether the mobile modal covers map controls.
  useEffect(() => {
    const sync = () => {
      const mobileCover = entry !== null && typeof window !== "undefined" && !isDesktopWidth(window.innerWidth);
      onSheetMetricsChange?.({
        heightCss: null,
        dragging: false,
        coversControls: mobileCover,
      });
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [entry, onSheetMetricsChange]);

  // Reset scroll to top and focus heading when opening or changing monument.
  useEffect(() => {
    const closedId = previousId.current;
    previousId.current = entry?.id ?? null;
    if (entry?.id === closedId) return;

    if (entry) {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      if (preserveFocusRef?.current) {
        preserveFocusRef.current = false;
      }
      headingRef.current?.focus({ preventScroll: true });
      activeComplexPillRef.current?.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
      return;
    }

    const active = document.activeElement;
    const focusIsLost = !active || active === document.body || modalRef.current?.contains(active);
    if (focusIsLost) {
      const opener = returnFocusToRef?.current;
      if (opener && opener.isConnected && opener !== document.body && !modalRef.current?.contains(opener)) {
        opener.focus({ preventScroll: true });
      } else {
        document.querySelector<HTMLElement>(".maplibregl-canvas")?.focus();
      }
    }
  }, [entry, preserveFocusRef, returnFocusToRef]);

  // Modal keyboard focus trap (Tab) and monument stepping (← / → without modifier keys).
  useEffect(() => {
    if (!entry || lightboxPhotoId !== null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const dialog = modalRef.current;
        if (!dialog) return;
        const focusables = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
          (el) => el.offsetParent !== null,
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey) {
          if (!active || active === first || !dialog.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !dialog.contains(active)) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onPrevEntry();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onNextEntry();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entry, lightboxPhotoId, onNextEntry, onPrevEntry]);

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
  const entryFamily = shown ? familyForEntry(shown) : null;
  const entryFamilies = shown ? familiesForEntry(shown) : [];
  const entryPeriod = shown ? periodBucketForEntry(shown) : "gupta";
  const accentColor = entryFamily ? FAMILY_ACCENT[entryFamily] : "#B44225";
  const displayOrdinal = shownIndex >= 0 ? shownIndex + 1 : 1;

  const shownMainImage = shown?.image;
  const shownDetailImage = shown?.detailImage;
  const lightboxPhotos = useMemo<readonly LightboxPhoto[]>(() => {
    const items: LightboxPhoto[] = [];
    if (shownMainImage) {
      items.push({ id: "main", label: "Monument view", image: shownMainImage });
    }
    if (shownDetailImage) {
      items.push({ id: "detail", label: "Detail & second view", image: shownDetailImage });
    }
    (shown?.extraImages ?? []).forEach((image, index) => {
      items.push({ id: `extra${index}`, label: `Further view ${index + 1}`, image });
    });
    return items;
  }, [shown?.extraImages, shownDetailImage, shownMainImage]);

  const hasTwoPhotos = Boolean(shownMainImage && shownDetailImage);
  const hasOnePhoto = Boolean(shownMainImage || shownDetailImage);

  const openLightbox = useCallback((id: SitePhotoId, trigger: HTMLButtonElement | null) => {
    lightboxTriggerRef.current = trigger;
    setLightboxPhotoId(id);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxPhotoId(null);
    lightboxTriggerRef.current?.focus();
  }, []);

  const isOpen = entry !== null;
  const trimmedPatron = shown?.patron.trim() ?? "";
  const isUnknownPatron = /^unknown\b/i.test(trimmedPatron);
  const isPlainUnknownPatron = /^unknown\.?$/i.test(trimmedPatron);
  const unknownPatronSnippet = isUnknownPatron && !isPlainUnknownPatron
    ? trimmedPatron.replace(/^unknown[\s.:;\-\u2013\u2014,]*/i, "").trim()
    : "";

  const descriptionText = shown?.description ?? "";
  const paragraphs = useMemo(
    () =>
      descriptionText
        ? descriptionText
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean)
        : [],
    [descriptionText],
  );
  const siteDateInfo = useMemo(() => (shown ? parseSiteDate(shown) : null), [shown]);

  return (
    <div
      className={styles.backdrop}
      data-open={isOpen}
      inert={!isOpen}
      onPointerDown={(event) => {
        pointerDownOnBackdropRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pointerDownOnBackdropRef.current) {
          onClose();
        }
        pointerDownOnBackdropRef.current = false;
      }}
    >
      <section
        ref={modalRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-label={shown ? `${shown.name} details` : "Site details"}
        style={{ "--monument-accent": accentColor } as React.CSSProperties}
      >
        {shown ? (
          <>
            {/* Top navigation bar */}
            <header className={styles.topBar}>
              <div className={styles.topBarRow}>
                <nav className={styles.navGroup} aria-label="Monument navigation">
                  <button
                    type="button"
                    className={styles.navBtn}
                    onClick={onPrevEntry}
                    aria-label="Previous monument"
                    data-tooltip="Previous monument (←)"
                  >
                    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                      <path
                        d="M12.5 4.8 7.3 10l5.2 5.2"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <span className={styles.ordinal}>
                    <span className={styles.ordinalPrefix}>Catalogue </span>
                    {String(displayOrdinal).padStart(3, "0")} / {totalSites}
                  </span>
                  <button
                    type="button"
                    className={styles.navBtn}
                    onClick={onNextEntry}
                    aria-label="Next monument"
                    data-tooltip="Next monument (→)"
                  >
                    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                      <path
                        d="m7.5 4.8 5.2 5.2-5.2 5.2"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </nav>

                <button
                  type="button"
                  className={styles.closeBtn}
                  onClick={onClose}
                  aria-label={`Close ${shown.name}`}
                  data-tooltip="Close monument view (Esc)"
                >
                  <svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true">
                    <path
                      d="M5 5l10 10M15 5L5 15"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                </button>
              </div>

              <div className={styles.topBarMeta}>
                <div className={styles.topBadges}>
                  {section ? (() => {
                    const badge = formatSectionBadge(section);
                    return (
                      <span className={styles.sectionPill} data-tooltip={badge.tooltip}>
                        {badge.label}
                      </span>
                    );
                  })() : null}
                  {shown.factCheck.commissionLabel ? (
                    <span className={entryPeriod === "later" ? styles.laterPill : styles.regionalPill}>
                      {shown.factCheck.commissionLabel}
                    </span>
                  ) : (
                    <span className={styles.guptaPill}>Gupta era</span>
                  )}
                </div>

                <div className={styles.topActions}>
                  <SaveSiteButton key={shown.id} id={shown.id} name={shown.name} />
                  {allSites ? (
                    <button
                      type="button"
                      className={styles.saveBtn}
                      data-compare="true"
                      data-tooltip="Set this monument beside another"
                      onClick={() => setCompareOpen(true)}
                    >
                      Compare
                    </button>
                  ) : null}
                </div>
              </div>
            </header>

            {/* Co-located archaeological complex quick-switcher strip */}
            {shownSiblings.length > 1 ? (
              <nav
                className={styles.complexStrip}
                aria-label={`${shownGroupLabel ?? "Co-located"} monuments`}
              >
                <span className={styles.complexStripLabel}>
                  {shownGroupLabel ? `${shownGroupLabel} complex` : "At this site"}
                </span>
                <div className={styles.complexPills}>
                  {shownSiblings.map((sib) => {
                    const isCurrent = sib.id === shown.id;
                    const label = formatComplexEntryLabel(sib, shownGroupLabel, groupTabLabels);
                    return (
                      <button
                        key={sib.id}
                        ref={isCurrent ? activeComplexPillRef : undefined}
                        type="button"
                        className={styles.complexPill}
                        aria-current={isCurrent ? "true" : undefined}
                        onClick={() => onSelectEntry(sib.id)}
                      >
                        <span className={styles.complexPillIcon} aria-hidden="true">
                          <MotifCanvas motif={resolveMotif(sib)} size={18} />
                        </span>
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </nav>
            ) : null}

            {/* Scrollable exhibition stage: 2 vivid images prominently centered first, then description */}
            <div ref={scrollRef} key={shown.id} className={styles.scrollBody}>
              {/* 1. Name, date and place */}
              <div className={styles.titleWrap}>
                <div className={styles.titleBlock}>
                  <div className={styles.titleRow}>
                    {entryFamily ? (
                      <SiteCategoryIcon
                        family={entryFamily}
                        variant={entryPeriod}
                        size={34}
                        className={styles.titleIcon}
                        decorative={false}
                      />
                    ) : null}
                    <div className={styles.titleText}>
                      <h2 ref={headingRef} tabIndex={-1} className={styles.monumentTitle}>
                        {shown.name}
                      </h2>
                      <p className={styles.datingText}>{shown.dating}</p>
                      <p className={styles.locationRow}>
                        {mapsUrl ? (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.mapsLink}
                            aria-label={`Open ${shown.name} in Google Maps`}
                            data-tooltip="Open in Google Maps"
                          >
                            <svg
                              viewBox="0 0 20 20"
                              width="15"
                              height="15"
                              aria-hidden="true"
                              className={styles.mapsLogo}
                            >
                              <path
                                d="M10 2.2c-3.1 0-5.6 2.5-5.6 5.6 0 4.2 5.6 10 5.6 10s5.6-5.8 5.6-10c0-3.1-2.5-5.6-5.6-5.6Z"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.6"
                                strokeLinejoin="round"
                              />
                              <circle cx="10" cy="7.8" r="2" fill="currentColor" />
                            </svg>
                            <span className={styles.locationText}>{shown.location}</span>
                          </a>
                        ) : (
                          <span className={styles.locationText}>{shown.location}</span>
                        )}
                        {shown.approximateLocation ? (
                          <span className={styles.approxTag}>Approximate locality</span>
                        ) : null}
                      </p>
                      {entryFamilies.length > 0 ? (
                        <div className={styles.tagRow} aria-label="Site classifications">
                          {entryFamilies.map((fam) => (
                            <span key={fam} className={styles.tagChip}>
                              {FAMILY_SINGULAR_LABEL[fam]}
                            </span>
                          ))}
                          {shown.state ? (
                            <span className={styles.stateChip}>{shown.state}</span>
                          ) : null}
                        </div>
                      ) : null}
                      {shown.inscription ? (
                        <button
                          type="button"
                          className={styles.inscriptionJump}
                          onClick={() => {
                            if (inscriptionDetailsRef.current) inscriptionDetailsRef.current.open = true;
                            inscriptionCardRef.current?.scrollIntoView({
                              behavior: "smooth",
                              block: "start",
                            });
                          }}
                        >
                          Read inscription &amp; translation
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {siteDateInfo ? (() => {
                    const rangeLeft = dateBarPercent(siteDateInfo.rangeStart);
                    const rangeRight = dateBarPercent(siteDateInfo.rangeEnd);
                    const rangeWidth = Math.max(2.4, rangeRight - rangeLeft);
                    const attribution = reignAttributionLabel(shown, siteDateInfo, REIGNS);
                    const summaryLabel = siteDateInfo.isExact
                      ? [
                          siteDateInfo.eraIntervalLabel ?? siteDateInfo.shortLabel,
                          attribution,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : `${siteDateInfo.shortLabel} (estimated range)`;

                    return (
                      <div
                        className={styles.miniDateBar}
                        role="group"
                        aria-label={`Timeline position across 319 to 675 CE: ${summaryLabel}`}
                      >
                        <div className={styles.miniDateHeader}>
                          <span
                            className={
                              siteDateInfo.isExact
                                ? styles.miniDateChipExact
                                : styles.miniDateChipRange
                            }
                          >
                            {summaryLabel}
                          </span>
                          <span className={styles.miniDateSpanLabel}>Gupta age · 319–675 CE</span>
                        </div>
                        <div className={styles.miniDateTrack} aria-hidden="true">
                          {DATE_BAR_TICKS.map((tick) => (
                            <span
                              key={tick}
                              className={styles.miniDateTick}
                              style={{ left: `${dateBarPercent(tick)}%` }}
                            />
                          ))}
                          {siteDateInfo.isExact ? (
                            siteDateInfo.exactYears.map((yr) => (
                              <span
                                key={yr}
                                className={styles.miniDatePin}
                                style={{ left: `${dateBarPercent(yr)}%` }}
                              />
                            ))
                          ) : (
                            <span
                              className={styles.miniDateRangeFill}
                              style={{ left: `${rangeLeft}%`, width: `${rangeWidth}%` }}
                            />
                          )}
                        </div>
                        <div className={styles.miniDateAxis} aria-hidden="true">
                          <span className={styles.miniDateAxisStart}>319</span>
                          {DATE_BAR_TICKS.map((tick) => (
                            <span
                              key={tick}
                              className={styles.miniDateAxisMid}
                              style={{ left: `${dateBarPercent(tick)}%` }}
                            >
                              {tick}
                            </span>
                          ))}
                          <span className={styles.miniDateAxisEnd}>675 CE</span>
                        </div>
                      </div>
                    );
                  })() : null}
                </div>
              </div>

              {/* 2. One large photograph, with a counter and arrows when there are two */}
              {hasTwoPhotos && shownMainImage && shownDetailImage ? (
                <PhotoCarousel
                  key={shown.id}
                  photos={lightboxPhotos.map((item) => ({
                    id: item.id,
                    role: item.id === "main" ? "Monument view" : "Second view",
                    photo: item.image,
                  }))}
                  siteName={shown.name}
                  onInspect={openLightbox}
                />
              ) : hasOnePhoto && (shownMainImage || shownDetailImage) ? (
                <div className={styles.gallerySingle}>
                  <GalleryPlate
                    photo={(shownMainImage ?? shownDetailImage)!}
                    id={shownMainImage ? "main" : "detail"}
                    siteName={shown.name}
                    roleLabel="Monument view"
                    onInspect={openLightbox}
                  />
                </div>
              ) : (
                <div className={styles.galleryFallback}>
                  <div className={styles.fallbackMotif}>
                    <MotifCanvas motif={resolveMotif(shown)} size={96} />
                  </div>
                  {shown.excludedImageNotice || shown.illustrationDoc ? (
                    <div className={styles.fallbackCopy}>
                      {shown.excludedImageNotice ? (
                        <p className={styles.fallbackLead}>{shown.excludedImageNotice}</p>
                      ) : null}
                      {shown.illustrationDoc ? (
                        <p className={styles.fallbackDoc}>
                          Documentation:{" "}
                          {shown.illustrationDoc.url ? (
                            <a
                              href={shown.illustrationDoc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {shown.illustrationDoc.label} ↗
                            </a>
                          ) : (
                            shown.illustrationDoc.label
                          )}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}

              <div className={styles.contentWrap}>
                {/* 3. Two-Column Editorial Narrative & Curatorial Metadata */}
                <div className={styles.editorialGrid}>
                  <div className={styles.narrativeCol}>
                    <div className={styles.description}>
                      {narrativeBlocks(paragraphs).map((block, idx) =>
                        block.label ? (
                          <section
                            key={idx}
                            className={styles.labelled}
                            data-kind={block.label === "What the inscription says" ? "quote" : undefined}
                          >
                            <h3 className={styles.labelHeading}>{block.label}</h3>
                            <p>{block.text}</p>
                          </section>
                        ) : (
                          <p key={idx}>{block.text}</p>
                        ),
                      )}
                    </div>

                    {shown.inscription ? (
                      <details ref={inscriptionDetailsRef} className={styles.detailsBox}>
                      <summary>Inscription and translation</summary>
                      <section
                        ref={inscriptionCardRef}
                        id="monument-inscription"
                        className={styles.inscriptionCard}
                        aria-label="Inscription text and translation"
                      >
                        <div className={styles.inscriptionTop}>
                          <h3 className={styles.subHeading}>Inscription</h3>
                          {(shown.inscription.script || shown.inscription.date) ? (
                            <span className={styles.inscriptionMeta}>
                              {[shown.inscription.script, shown.inscription.date]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          ) : null}
                        </div>
                        {shown.inscription.brahmiText ? (
                          <div className={styles.inscriptionBrahmiBox}>
                            <span className={styles.inscriptionBrahmiLabel}>
                              Brahmi script (Unicode)
                            </span>
                            <p className={styles.inscriptionBrahmi} lang="sa-Brah">
                              {shown.inscription.brahmiText}
                            </p>
                          </div>
                        ) : null}
                        <div className={styles.inscriptionColumns}>
                          <div>
                            <h4 className={styles.inscriptionColTitle}>Original text</h4>
                            <p className={styles.inscriptionOriginal}>
                              {shown.inscription.originalText}
                            </p>
                          </div>
                          <div>
                            <h4 className={styles.inscriptionColTitle}>Translation</h4>
                            <p className={styles.inscriptionTrans}>
                              {shown.inscription.translation}
                            </p>
                          </div>
                        </div>
                        {shown.inscription.source ? (
                          <p className={styles.inscriptionSource}>
                            Edition: {shown.inscription.source}
                          </p>
                        ) : null}
                      </section>
                      </details>
                    ) : null}
                  </div>

                  <aside className={styles.factsCol} aria-label="Historical facts and sources">
                    <details className={styles.detailsBox}>
                    <summary>Dating and patronage</summary>
                    <dl className={styles.factsList}>
                      <div className={styles.factItem}>
                        <dt>Dating</dt>
                        <dd>{shown.dating}</dd>
                      </div>
                      {isUnknownPatron ? (
                        isPlainUnknownPatron ? (
                          <div className={styles.factItemCompact}>
                            <dt>Patron</dt>
                            <dd>Unknown</dd>
                          </div>
                        ) : (
                          <div className={styles.factItemCompactDetailsRow}>
                            <dt className={styles.srOnly}>Patron or builder</dt>
                            <dd className={styles.factItemCompactDetailsDd}>
                              <details className={styles.factItemCompactDetails}>
                                <summary>
                                  <span className={styles.factCompactLabel}>Patron</span>
                                  <span className={styles.factCompactValueGroup}>
                                    <span className={styles.factCompactUnknown}>Unknown</span>
                                    {unknownPatronSnippet ? (
                                      <span className={styles.factCompactSnippet}>
                                        · {unknownPatronSnippet}
                                      </span>
                                    ) : null}
                                    <span className={styles.factCompactCue} aria-hidden="true">
                                      <span className={styles.factCompactCueOpen}>+ note</span>
                                      <span className={styles.factCompactCueClose}>− note</span>
                                    </span>
                                  </span>
                                </summary>
                                <p className={styles.factCompactNote}>{trimmedPatron}</p>
                              </details>
                            </dd>
                          </div>
                        )
                      ) : (
                        <div className={styles.factItem}>
                          <dt>Patron or builder</dt>
                          <dd>{shown.patron}</dd>
                        </div>
                      )}
                      {shown.motive?.trim() ? (
                        <div className={styles.factItem}>
                          <dt>Historical motive</dt>
                          <dd>{shown.motive}</dd>
                        </div>
                      ) : null}
                      <div className={styles.factItem}>
                        <dt>Catalogue entry</dt>
                        <dd>№ {shown.id}</dd>
                      </div>
                    </dl>
                    </details>

                    {showDisclaimer ? (
                      <aside
                        className={styles.disclaimer}
                        data-tone={tone}
                        aria-label="Source disclaimer"
                      >
                        <h3 className={styles.disclaimerHeading}>
                          {disclaimerTitle(shown, tone)}
                        </h3>
                        {shown.factCheck.errorCorrection ? (
                          <p className={styles.disclaimerText}>
                            <strong>Catalogue states:</strong>{" "}
                            {shown.factCheck.errorCorrection.catalogueSays}.{" "}
                            <strong>Fact-check:</strong>{" "}
                            {shown.factCheck.errorCorrection.correction}.
                          </p>
                        ) : null}
                        {shown.factCheck.datingContextNote ? (
                          <p className={styles.disclaimerText}>
                            {shown.factCheck.datingContextNote}
                          </p>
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
                            Flagged in the Gupta Sites Guide audit with minor wording, rounding, or
                            coordinate-precision caveats.
                          </p>
                        ) : null}
                        {!hasSpecificNotes && shown.factCheck.verdict === "questionable" ? (
                          <p className={styles.disclaimerText}>
                            Flagged in the Gupta Sites Guide audit as a questionable Gupta-period
                            inclusion or unconfirmed attribution.
                          </p>
                        ) : null}
                      </aside>
                    ) : null}

                    <details className={styles.sourcesBox}>
                      <summary>
                        <span>Sources ({shown.sources.length})</span>
                        <span className={styles.sourceCodes}>
                          {summarizePrimarySource(shown, sourcesByCode)}
                        </span>
                      </summary>
                      <div className={styles.coordsBlock}>
                        {shown.coordinateDisplay ? (
                          <span className={styles.coordValue}>{shown.coordinateDisplay}</span>
                        ) : null}
                        {shown.coordinateSourceUrl ? (
                          <a
                            href={shown.coordinateSourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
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
                          const citationUrl = ref?.url?.startsWith(
                            "https://www.openstreetmap.org/",
                          )
                            ? null
                            : ref?.url;
                          return (
                            <li key={`${src.code}-${idx}`}>
                              <span className={styles.sourceCode}>{src.code}</span>
                              {src.detail ? (
                                <span className={styles.sourceDetail}> {src.detail}</span>
                              ) : null}
                              {ref ? (
                                <span className={styles.sourceCitation}>
                                  {" — "}
                                  {citationUrl ? (
                                    <a
                                      href={citationUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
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
                  </aside>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {shown && compareOpen && allSites ? (
        <CompareDialog sites={allSites} firstId={shown.id} onClose={() => setCompareOpen(false)} />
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
    </div>
  );
}

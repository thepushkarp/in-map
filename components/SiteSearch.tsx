"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { City } from "@/data/cities";
import type { CatalogueEntry } from "@/lib/catalogue";
import { familyForEntry, periodBucketForEntry } from "@/lib/motif-families";
import SiteCategoryIcon from "./SiteCategoryIcon";
import { expandSearchQuery, normalizeSearchText } from "@/lib/search-aliases";
import styles from "./SiteSearch.module.css";

const FEATURED_SITE_IDS: readonly string[] = ["093", "001", "022", "005", "130"];

export type SiteSearchProps = {
  sites: readonly CatalogueEntry[];
  cities: readonly City[];
  onSelectSite: (siteId: string) => void;
  onSelectCity: (city: City) => void;
  disabled?: boolean;
};

export type AtlasSearchResult =
  | {
      kind: "site";
      id: string;
      site: CatalogueEntry;
      score: number;
    }
  | {
      kind: "city";
      id: string;
      city: City;
      score: number;
    };

const normalizeText = normalizeSearchText;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function shortLocality(location: string): string {
  const parts = location
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length <= 2) return parts.join(", ");
  return `${parts[0]}, ${parts[parts.length - 1]}`;
}

function scoreField(
  raw: string | undefined,
  normQuery: string,
  wordBoundaryRe: RegExp,
  weights: { exact: number; prefix: number; word: number; substring: number },
): number {
  if (!raw) return 0;
  const norm = normalizeText(raw);
  if (!norm) return 0;
  if (norm === normQuery) return weights.exact;
  if (norm.startsWith(normQuery)) return weights.prefix;
  if (wordBoundaryRe.test(norm)) return weights.word;
  if (norm.includes(normQuery)) return weights.substring;
  return 0;
}

/**
 * Pure ranked search across atlas monuments and ancient cities.
 * Ranks exact/prefix matches on name highest, then word-boundary matches,
 * then substring matches on name, modern city name, location, patron, dating, and attribution.
 */
export function searchAtlas(
  query: string,
  sites: readonly CatalogueEntry[],
  cities: readonly City[],
  limit = 10,
): AtlasSearchResult[] {
  const base = normalizeText(query);
  if (!base || limit <= 0) return [];

  // Search the query as typed, then its other spellings (ancient or modern name, Hindi,
  // scholarly transliteration), and keep the best score for each place.
  const best = new Map<string, AtlasSearchResult>();
  expandSearchQuery(base).forEach((variant, index) => {
    for (const result of searchOnce(variant, sites, cities)) {
      const score = index === 0 ? result.score : result.score - 15;
      const previous = best.get(result.id);
      if (!previous || score > previous.score) best.set(result.id, { ...result, score });
    }
  });

  const results = [...best.values()];
  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const nameA = a.kind === "site" ? a.site.name : a.city.name;
    const nameB = b.kind === "site" ? b.site.name : b.city.name;
    if (nameA.length !== nameB.length) return nameA.length - nameB.length;
    return nameA.localeCompare(nameB);
  });
  return results.slice(0, limit);
}

function searchOnce(
  normQuery: string,
  sites: readonly CatalogueEntry[],
  cities: readonly City[],
): AtlasSearchResult[] {

  const tokens = normQuery.split(" ").filter(Boolean);
  const wordBoundaryRe = new RegExp(`(?:^|[\\s\\-\u2013\u2014,/(\\[])${escapeRegExp(normQuery)}`);

  const results: AtlasSearchResult[] = [];

  for (const city of cities) {
    const nameScore = scoreField(city.name, normQuery, wordBoundaryRe, {
      exact: 1200,
      prefix: 1000,
      word: 720,
      substring: 500,
    });
    const modernScore = scoreField(city.modern, normQuery, wordBoundaryRe, {
      exact: 960,
      prefix: 860,
      word: 640,
      substring: 440,
    });

    let score = Math.max(nameScore, modernScore);

    if (score === 0 && tokens.length > 1) {
      const combined = normalizeText([city.name, city.modern ?? ""].join(" "));
      if (tokens.every((token) => combined.includes(token))) {
        score = 260;
      }
    }

    if (score > 0) {
      results.push({
        kind: "city",
        id: `city:${city.name}`,
        city,
        score,
      });
    }
  }

  for (const site of sites) {
    const nameScore = scoreField(site.name, normQuery, wordBoundaryRe, {
      exact: 1200,
      prefix: 1000,
      word: 720,
      substring: 500,
    });

    const idNorm = normalizeText(site.id);
    const idStripped = idNorm.replace(/^0+/, "");
    const queryStripped = normQuery.replace(/^#/, "").replace(/^0+/, "");
    let idScore = 0;
    if (idNorm === normQuery || (queryStripped && idStripped === queryStripped && /^\d+$/.test(queryStripped))) {
      idScore = 660;
    } else if (idNorm.startsWith(normQuery)) {
      idScore = 420;
    }

    const locationScore = scoreField(site.location, normQuery, wordBoundaryRe, {
      exact: 420,
      prefix: 380,
      word: 320,
      substring: 210,
    });
    const patronScore = scoreField(site.patron, normQuery, wordBoundaryRe, {
      exact: 340,
      prefix: 300,
      word: 250,
      substring: 170,
    });
    const commissionScore = scoreField(site.factCheck.commissionLabel, normQuery, wordBoundaryRe, {
      exact: 310,
      prefix: 280,
      word: 230,
      substring: 150,
    });
    const datingScore = scoreField(site.dating, normQuery, wordBoundaryRe, {
      exact: 260,
      prefix: 230,
      word: 190,
      substring: 130,
    });

    let score = Math.max(
      nameScore,
      idScore,
      locationScore,
      patronScore,
      commissionScore,
      datingScore,
    );

    // Inscriptions can be found by their own words: the text, its translation and the description.
    if (score === 0 && normQuery.length >= 4) {
      const inscriptionText = normalizeText(
        [
          site.inscription?.originalText ?? "",
          site.inscription?.translation ?? "",
          site.inscription?.source ?? "",
        ].join(" "),
      );
      if (inscriptionText.includes(normQuery)) score = 150;
      else if (normalizeText(site.description).includes(normQuery)) score = 110;
    }

    if (score === 0 && tokens.length > 1) {
      const combined = normalizeText(
        [
          site.name,
          site.location,
          site.patron,
          site.dating,
          site.id,
          site.factCheck.commissionLabel ?? "",
        ].join(" "),
      );
      if (tokens.every((token) => combined.includes(token))) {
        const normName = normalizeText(site.name);
        const nameTokenHits = tokens.filter((token) => normName.includes(token)).length;
        score = 180 + nameTokenHits * 60;
      }
    }

    if (score > 0) {
      results.push({
        kind: "site",
        id: `site:${site.id}`,
        site,
        score,
      });
    }
  }

  return results;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export default function SiteSearch({
  sites,
  cities,
  onSelectSite,
  onSelectCity,
  disabled = false,
}: SiteSearchProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const trimmedQuery = query.trim();
  const featuredResults = useMemo<AtlasSearchResult[]>(() => {
    const byId = new Map(sites.map((s) => [s.id, s]));
    const items: AtlasSearchResult[] = [];
    for (const id of FEATURED_SITE_IDS) {
      const site = byId.get(id);
      if (site) items.push({ kind: "site", id: `site:${site.id}`, site, score: 1000 });
    }
    return items;
  }, [sites]);

  const queryResults = useMemo(
    () => searchAtlas(trimmedQuery, sites, cities, 10),
    [trimmedQuery, sites, cities],
  );
  const showingFeatured = trimmedQuery.length === 0;
  const results = showingFeatured ? featuredResults : queryResults;

  const isDropdownOpen = open && !disabled && (trimmedQuery.length > 0 || featuredResults.length > 0);
  const clampedActiveIndex =
    results.length > 0 ? Math.min(Math.max(activeIndex, 0), results.length - 1) : -1;
  const activeOptionId =
    isDropdownOpen && clampedActiveIndex >= 0
      ? `${listboxId}-opt-${clampedActiveIndex}`
      : undefined;

  // Global keyboard shortcut: "/" or Cmd/Ctrl+K focuses the search input.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (disabled) return;
      if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
        return;
      }

      const isSlash =
        event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;
      const isCmdK =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "k";

      if (!isSlash && !isCmdK) return;

      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
      if (inputRef.current?.value.trim()) {
        setOpen(true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled]);

  // Close dropdown on click outside.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Keep keyboard-highlighted option scrolled into view.
  useEffect(() => {
    if (!isDropdownOpen || clampedActiveIndex < 0) return;
    optionRefs.current[clampedActiveIndex]?.scrollIntoView({ block: "nearest" });
  }, [isDropdownOpen, clampedActiveIndex]);

  const handleSelect = useCallback(
    (result: AtlasSearchResult) => {
      setOpen(false);
      setQuery("");
      setActiveIndex(0);
      inputRef.current?.blur();
      if (result.kind === "site") {
        onSelectSite(result.site.id);
      } else {
        onSelectCity(result.city);
      }
    },
    [onSelectCity, onSelectSite],
  );

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      if (results.length === 0) return;
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
      } else {
        setActiveIndex((prev) => (prev + 1) % results.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      if (results.length === 0) return;
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(results.length - 1);
      } else {
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      }
      return;
    }

    if (event.key === "Enter") {
      if (!isDropdownOpen || results.length === 0) return;
      event.preventDefault();
      const target = results[clampedActiveIndex >= 0 ? clampedActiveIndex : 0];
      if (target) handleSelect(target);
      return;
    }

    if (event.key === "Escape") {
      if (open || query) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        setQuery("");
        setActiveIndex(0);
      } else {
        inputRef.current?.blur();
      }
    }
  };

  return (
    <div ref={rootRef} className={styles.root} data-disabled={disabled}>
      <div className={styles.bar} data-open={isDropdownOpen}>
        <svg
          className={styles.searchIcon}
          viewBox="0 0 18 18"
          width="15"
          height="15"
          aria-hidden="true"
        >
          <circle
            cx="7.7"
            cy="7.7"
            r="5.1"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="m11.5 11.5 4 4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinecap="round"
          />
        </svg>

        <input
          ref={inputRef}
          type="text"
          role="combobox"
          className={styles.input}
          value={query}
          disabled={disabled}
          placeholder="Search sites or cities…"
          aria-label="Search sites or cities"
          aria-autocomplete="list"
          aria-expanded={isDropdownOpen}
          aria-controls={isDropdownOpen ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          autoComplete="off"
          spellCheck={false}
          onFocus={() => {
            setOpen(true);
          }}
          onChange={(event) => {
            const next = event.target.value;
            setQuery(next);
            setActiveIndex(0);
            setOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
        />

        {query.length > 0 ? (
          <button
            type="button"
            className={styles.clearBtn}
            aria-label="Clear search"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setQuery("");
              setActiveIndex(0);
              setOpen(false);
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        ) : (
          <kbd className={styles.shortcutBadge} aria-hidden="true" title="Press / to search">
            /
          </kbd>
        )}
      </div>

      {isDropdownOpen ? (
        <div
          id={listboxId}
          role="listbox"
          aria-label={showingFeatured ? "Featured monuments" : "Search results"}
          className={styles.dropdown}
        >
          {showingFeatured ? (
            <div className={styles.sectionHeader} aria-hidden="true">
              Featured monuments
            </div>
          ) : null}
          {results.length === 0 ? (
            <div className={styles.emptyState} role="status" aria-live="polite">
              No matching sites or cities
            </div>
          ) : (
            results.map((result, idx) => {
              const isActive = idx === clampedActiveIndex;
              const optionId = `${listboxId}-opt-${idx}`;

              if (result.kind === "city") {
                const { city } = result;
                const isCapital = city.tier === "capital";
                return (
                  <button
                    key={result.id}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    id={optionId}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    data-no-tooltip="true"
                    className={styles.option}
                    data-active={isActive}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(result)}
                  >
                    <span className={styles.optionIcon} aria-hidden="true">
                      {isCapital ? (
                        <svg viewBox="0 0 24 24" width="22" height="22">
                          <circle
                            cx="12"
                            cy="12"
                            r="9.2"
                            fill="var(--paper)"
                            stroke="var(--ink)"
                            strokeWidth="1.35"
                          />
                          <circle
                            cx="12"
                            cy="12"
                            r="6.2"
                            fill="none"
                            stroke="var(--gold-rosette)"
                            strokeWidth="1.5"
                          />
                          <rect x="9.5" y="9.5" width="5" height="5" rx="0.5" fill="var(--ink)" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="22" height="22">
                          <circle
                            cx="12"
                            cy="12"
                            r="8.4"
                            fill="var(--paper)"
                            stroke="var(--ink)"
                            strokeWidth="1.25"
                          />
                          <circle
                            cx="12"
                            cy="12"
                            r="5.2"
                            fill="none"
                            stroke="var(--ink-secondary)"
                            strokeWidth="1"
                          />
                          <circle cx="12" cy="12" r="2.4" fill="var(--brass)" />
                        </svg>
                      )}
                    </span>
                    <span className={styles.optionBody}>
                      <span className={styles.optionTitle}>
                        <span>{city.name}</span>
                        {city.modern ? (
                          <span className={styles.cityModern}> ({city.modern})</span>
                        ) : null}
                      </span>
                      <span className={styles.optionMetaRow}>
                        <span className={styles.cityTag}>
                          {isCapital ? "Imperial capital" : "Ancient city"}
                        </span>
                      </span>
                    </span>
                  </button>
                );
              }

              const { site } = result;
              const family = familyForEntry(site);
              const variant = periodBucketForEntry(site);
              const locality = shortLocality(site.location);

              return (
                <button
                  key={result.id}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  id={optionId}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  data-no-tooltip="true"
                  className={styles.option}
                  data-active={isActive}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(result)}
                >
                  <span className={styles.optionIcon} aria-hidden="true">
                    <SiteCategoryIcon family={family} variant={variant} size={22} />
                  </span>
                  <span className={styles.optionBody}>
                    <span className={styles.optionTitle}>{site.name}</span>
                    <span className={styles.optionMeta}>
                      {site.dating}
                      {locality ? ` · ${locality}` : ""}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}

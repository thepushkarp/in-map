/**
 * The reader's own lists, kept in this browser only: monuments they saved, and the last few they opened.
 * Nothing is sent anywhere. If storage is unavailable the lists are simply empty.
 */
const SAVED_KEY = "gupta-atlas-saved-v1";
const RECENT_KEY = "gupta-atlas-recent-v1";
const RECENT_LIMIT = 8;

/** Fired on `window` whenever either list changes. */
export const READER_LISTS_EVENT = "gupta-atlas:reader-lists";

function read(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function write(key: string, ids: readonly string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
    window.dispatchEvent(new Event(READER_LISTS_EVENT));
  } catch {
    // Private browsing or full storage: the list is not kept.
  }
}

export function getSavedSites(): string[] {
  return read(SAVED_KEY);
}

export function isSiteSaved(id: string): boolean {
  return read(SAVED_KEY).includes(id);
}

/** Adds or removes a site from the saved list; returns whether it is saved afterwards. */
export function toggleSavedSite(id: string): boolean {
  const saved = read(SAVED_KEY);
  const next = saved.includes(id) ? saved.filter((item) => item !== id) : [id, ...saved];
  write(SAVED_KEY, next);
  return next.includes(id);
}

export function getRecentSites(): string[] {
  return read(RECENT_KEY);
}

export function noteSiteOpened(id: string): void {
  const recent = read(RECENT_KEY);
  if (recent[0] === id) return;
  write(RECENT_KEY, [id, ...recent.filter((item) => item !== id)].slice(0, RECENT_LIMIT));
}

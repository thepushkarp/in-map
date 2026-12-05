import { SITE_GROUPS, type SiteGroup } from "@/data/sites";

/**
 * Stateful no-repeat shuffle deck over the 110 located map groups so every location (whether a
 * single shrine or a 6-entry complex like Udayagiri) has equal odds on each cycle.
 */
export class RandomSiteDeck {
  private pool: SiteGroup[] = [];
  private readonly groups: readonly SiteGroup[];
  private readonly rng: () => number;

  constructor(groups: readonly SiteGroup[] = SITE_GROUPS, rng: () => number = Math.random) {
    this.groups = groups;
    this.rng = rng;
  }

  private refill(excludeGroupId?: string | null): void {
    const items = [...this.groups];
    // Fisher-Yates shuffle
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    // Avoid drawing the currently open location first after a reshuffle.
    if (excludeGroupId && items.length > 1 && items[items.length - 1].id === excludeGroupId) {
      [items[0], items[items.length - 1]] = [items[items.length - 1], items[0]];
    }
    this.pool = items;
  }

  /** Draws the next entry id, avoiding `currentGroupId` whenever another location exists. */
  nextEntryId(currentGroupId?: string | null): string | null {
    if (this.groups.length === 0) return null;
    if (this.pool.length === 0) this.refill(currentGroupId);

    let group = this.pool.pop()!;
    if (group.id === currentGroupId && this.groups.length > 1) {
      if (this.pool.length === 0) this.refill(currentGroupId);
      const alternate = this.pool.pop()!;
      // Put the skipped group back at the bottom of the deck so it is still visited this cycle.
      this.pool.unshift(group);
      group = alternate;
    }

    const entryIndex = Math.floor(this.rng() * group.entryIds.length);
    return group.entryIds[entryIndex] ?? null;
  }
}

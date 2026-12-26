import type { SiteGroup } from "./catalogue";

/**
 * Restricts each site group's `entryIds` to entries matching the active reign so random
 * draws at multi-phase complexes (e.g. Udayagiri) never open an out-of-reign monument.
 */
export function filterGroupsForReign(
  groups: readonly SiteGroup[],
  isEntryInReign: (entryId: string) => boolean,
): SiteGroup[] {
  const result: SiteGroup[] = [];
  for (const group of groups) {
    const matchingIds = group.entryIds.filter(isEntryInReign);
    if (matchingIds.length === 0) continue;
    result.push(
      matchingIds.length === group.entryIds.length
        ? group
        : { ...group, entryIds: matchingIds },
    );
  }
  return result;
}

/**
 * Stateful no-repeat shuffle deck over the located map groups so every location (whether a
 * single shrine or a multi-entry complex like Udayagiri) has equal odds on each cycle.
 */
export class RandomSiteDeck {
  private pool: SiteGroup[] = [];
  private readonly groups: readonly SiteGroup[];
  private readonly rng: () => number;

  constructor(groups: readonly SiteGroup[], rng: () => number = Math.random) {
    this.groups = groups;
    this.rng = rng;
  }

  private refill(excludeGroupId?: string | null): void {
    const items = [...this.groups];
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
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
      this.pool.unshift(group);
      group = alternate;
    }

    const entryIndex = Math.floor(this.rng() * group.entryIds.length);
    return group.entryIds[entryIndex] ?? null;
  }
}

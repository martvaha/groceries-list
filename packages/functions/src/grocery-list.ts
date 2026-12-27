/** What agents can do with one list. Items are addressed by name, because agents hear or read names. */

export interface StoredItem {
  id: string;
  name: string;
  active: boolean;
  groupId?: string;
  description?: string | null;
  /** Milliseconds; decides between items with the same name. */
  modified: number;
}

export interface StoredGroup {
  id: string;
  name: string;
}

/** Soft-deleted items and groups are never returned. */
export interface ListStorage {
  items(): Promise<StoredItem[]>;
  groups(): Promise<StoredGroup[]>;
  setActive(itemIds: string[], active: boolean): Promise<void>;
  /** False, and nothing written, if an overlapping call has just created an item with this name. */
  create(item: { name: string; groupId?: string }): Promise<boolean>;
}

export class UnknownCategoryError extends Error {
  constructor(public readonly categories: string[]) {
    super('Unknown category');
  }
}

export const normalize = (name: string) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('et');
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'et');

export class GroceryList {
  constructor(private storage: ListStorage) {}

  /** What is to be bought now. */
  async current() {
    const { items, categoryOf } = await this.load();
    return {
      items: items
        .filter((item) => item.active)
        .sort(byName)
        .map((item) => ({
          name: item.name,
          category: categoryOf(item),
          ...(item.description ? { description: item.description } : {}),
        })),
    };
  }

  /** Every item that was ever entered, also those not on the list now. */
  async known() {
    const { items, groups, categoryOf } = await this.load();
    return {
      items: items.sort(byName).map((item) => ({ name: item.name, category: categoryOf(item), onList: item.active })),
      categories: groups.map((group) => group.name),
    };
  }

  async add(names: string[]) {
    const { found, unknown } = await this.find(names);
    const best = found.map(([item]) => item);
    const missing = best.filter((item) => !item.active);
    if (missing.length) await this.storage.setActive(missing.map((item) => item.id), true);
    return {
      added: missing.map((item) => item.name),
      alreadyOnList: best.filter((item) => item.active).map((item) => item.name),
      unknown,
    };
  }

  /** Marks as done, like ticking an item off in the app. The item stays known. */
  async remove(names: string[]) {
    const { found, unknown } = await this.find(names);
    // All items with the name, or it would still be on the list afterwards.
    const present = found.flat().filter((item) => item.active);
    if (present.length) await this.storage.setActive(present.map((item) => item.id), false);
    const best = found.map(([item]) => item);
    return {
      removed: best.filter((item) => item.active).map((item) => item.name),
      notOnList: best.filter((item) => !item.active).map((item) => item.name),
      unknown,
    };
  }

  /** Creates an item and puts it on the list. An item that exists already is only put on the list. */
  async create(name: string, category?: string) {
    const existing = await this.add([name]);
    if (!existing.unknown.length) return { created: false, name: [...existing.added, ...existing.alreadyOnList][0] };

    const groups = await this.storage.groups();
    const group = category ? groups.find((candidate) => normalize(candidate.name) === normalize(category)) : undefined;
    if (category && !group) throw new UnknownCategoryError(groups.map((candidate) => candidate.name));

    const cleanName = name.trim().replace(/\s+/g, ' ');
    const created = await this.storage.create({ name: cleanName, ...(group ? { groupId: group.id } : {}) });
    return { created, name: cleanName };
  }

  private async load() {
    const [items, groups] = await Promise.all([this.storage.items(), this.storage.groups()]);
    const names = new Map(groups.map((group) => [group.id, group.name]));
    return { items, groups, categoryOf: (item: StoredItem) => names.get(item.groupId ?? '') ?? null };
  }

  /** For each known name, the items that have it: one that is on the list comes first, then the latest. */
  private async find(names: string[]) {
    const byNormalizedName = new Map<string, StoredItem[]>();
    const bestFirst = (await this.storage.items()).sort(
      (a, b) => Number(b.active) - Number(a.active) || b.modified - a.modified,
    );
    for (const item of bestFirst) {
      const key = normalize(item.name);
      const same = byNormalizedName.get(key);
      if (same) same.push(item);
      else byNormalizedName.set(key, [item]);
    }

    const found = new Set<StoredItem[]>();
    const unknown: string[] = [];
    for (const name of names) {
      const items = byNormalizedName.get(normalize(name));
      if (items) found.add(items);
      else unknown.push(name);
    }
    return { found: [...found], unknown };
  }
}

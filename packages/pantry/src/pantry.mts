import type { PantryItem } from './item.mts';

import { InvalidItemError, ItemNotFoundError } from './errors.mts';
import { expiresWithin } from './expiry.mts';
import { needsReorder } from './reorder.mts';

export class Pantry {
  private readonly items = new Map<string, PantryItem>();

  constructor(items: readonly PantryItem[] = []) {
    for (const item of items) {
      this.add(item);
    }
  }

  add(item: PantryItem): void {
    if (this.items.has(item.id)) {
      throw new InvalidItemError(`the id ${item.id} is already in the pantry`);
    }
    this.items.set(item.id, item);
  }

  expiringWithin(today: string, days: number): readonly PantryItem[] {
    return this.list().filter(item => expiresWithin(item, today, days));
  }

  get(id: string): PantryItem {
    const item = this.items.get(id);
    if (item === undefined) {
      throw new ItemNotFoundError(id);
    }
    return item;
  }

  list(): readonly PantryItem[] {
    return [...this.items.values()].sort((left, right) => left.name.localeCompare(right.name));
  }

  lowStock(): readonly PantryItem[] {
    return this.list().filter(needsReorder);
  }

  replace(item: PantryItem): void {
    this.get(item.id);
    this.items.set(item.id, item);
  }
}

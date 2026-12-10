import { describe, expect, it } from 'vitest';
import { Pantry } from '@larder/pantry';

import { SeedItems } from '../src/seed.mts';

describe('SeedItems', () => {
  it('holds eight items with distinct ids', () => {
    expect(SeedItems).toHaveLength(8);
    expect(new Set(SeedItems.map(item => item.id)).size).toBe(SeedItems.length);
  });

  it('loads into a pantry', () => {
    expect(new Pantry(SeedItems).list()).toHaveLength(SeedItems.length);
  });

  it('includes items that need reordering and items that do not', () => {
    const lowStock = new Pantry(SeedItems).lowStock();
    expect(lowStock.length).toBeGreaterThan(0);
    expect(lowStock.length).toBeLessThan(SeedItems.length);
  });
});

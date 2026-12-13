import { describe, expect, it } from 'vitest';

import * as barrel from '../src/index.mts';

describe('index', () => {
  it('exposes the public names', () => {
    expect(Object.keys(barrel).toSorted()).toStrictEqual([
      'InvalidExpiryWindowError',
      'InvalidItemError',
      'ItemNotFoundError',
      'Pantry',
      'consume',
      'expiresWithin',
      'isExpired',
      'needsReorder',
      'pantryItem',
      'reorderQuantityOf',
      'restock',
    ]);
  });
});

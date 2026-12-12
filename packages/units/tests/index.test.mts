import { describe, expect, it } from 'vitest';

import * as units from '../src/index.mts';

describe('the package entry', () => {
  it('exposes the quantity, money and error names', () => {
    expect(Object.keys(units).toSorted()).toStrictEqual([
      'UnitMismatchError',
      'add',
      'compare',
      'convert',
      'dimensionOf',
      'format',
      'formatMinor',
      'formatQuantity',
      'lineTotal',
      'money',
      'quantity',
      'subtract',
      'totalOf',
    ]);
  });
});

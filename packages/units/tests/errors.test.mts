import { describe, expect, it } from 'vitest';

import { UnitMismatchError } from '../src/errors.mts';

describe('UnitMismatchError', () => {
  it('carries the units of the failed conversion', () => {
    const error = new UnitMismatchError({ from: 'g', to: 'l' });
    expect(error.from).toBe('g');
    expect(error.to).toBe('l');
  });

  it('names both units in its message', () => {
    expect(new UnitMismatchError({ from: 'kg', to: 'count' }).message).toBe(
      'Cannot convert kg to count',
    );
  });

  it('is an Error with its own name', () => {
    const error = new UnitMismatchError({ from: 'ml', to: 'g' });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('UnitMismatchError');
  });

  it('keeps the cause it is given', () => {
    const cause = new Error('upstream');
    expect(new UnitMismatchError({ from: 'g', to: 'l' }, { cause }).cause).toBe(cause);
  });
});

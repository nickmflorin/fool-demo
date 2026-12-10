import { describe, expect, it } from 'vitest';

import { InvalidItemError, ItemNotFoundError } from '../src/errors.mts';

describe('errors', () => {
  it('carries the missing id on an item-not-found error', () => {
    const error = new ItemNotFoundError('flour');
    expect(error).toBeInstanceOf(Error);
    expect({ id: error.id, message: error.message, name: error.name }).toStrictEqual({
      id: 'flour',
      message: 'No pantry item has the id flour',
      name: 'ItemNotFoundError',
    });
  });

  it('carries the reason on an invalid-item error', () => {
    const error = new InvalidItemError('the id is empty');
    expect(error).toBeInstanceOf(Error);
    expect({ message: error.message, name: error.name, reason: error.reason }).toStrictEqual({
      message: 'Invalid pantry item: the id is empty',
      name: 'InvalidItemError',
      reason: 'the id is empty',
    });
  });

  it.each<[string, Error]>([
    ['an item-not-found error', new ItemNotFoundError('flour', { cause: 'missing' })],
    ['an invalid-item error', new InvalidItemError('the id is empty', { cause: 'missing' })],
  ])('keeps the cause of %s', (_label, error) => {
    expect(error.cause).toBe('missing');
  });
});

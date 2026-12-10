import { describe, expect, it } from 'vitest';

import { collectedList, collectedValues, commaList } from '../../src/cli/option-parsers.mts';

describe('commaList', () => {
  it.each<[string, string, string[]]>([
    ['trims each item and drops the empty ones', ' a, ,b ,', ['a', 'b']],
    ['reads an empty string as no items', '', []],
    ['reads a value with no comma as one item', 'x', ['x']],
  ])('%s', (_label, value, expected) => {
    expect(commaList(value)).toStrictEqual(expected);
  });
});

describe('collectedValues', () => {
  it.each<[string, string, readonly string[] | undefined, string[]]>([
    ['keeps a first occurrence whole, commas included', 'a,b', undefined, ['a,b']],
    ['appends a later occurrence to the values before it', 'c', ['a'], ['a', 'c']],
  ])('%s', (_label, value, previous, expected) => {
    expect(collectedValues(value, previous)).toStrictEqual(expected);
  });
});

describe('collectedList', () => {
  it.each<[string, string, readonly string[] | undefined, string[]]>([
    ['splits a first occurrence on commas', 'a,b', undefined, ['a', 'b']],
    ['appends a later occurrence to the items before it', 'c', ['a'], ['a', 'c']],
  ])('%s', (_label, value, previous, expected) => {
    expect(collectedList(value, previous)).toStrictEqual(expected);
  });
});

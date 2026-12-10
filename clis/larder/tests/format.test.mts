import { describe, expect, it } from 'vitest';

import { formatTable } from '../src/format.mts';

describe('formatTable', () => {
  it('pads every column to its widest cell and separates columns by two spaces', () => {
    expect(
      formatTable([
        ['NAME', 'QTY'],
        ['Flour', '2 kg'],
        ['Rice', '500 g'],
      ]),
    ).toStrictEqual(['NAME   QTY', 'Flour  2 kg', 'Rice   500 g'].join('\n'));
  });

  it('leaves no trailing whitespace on a line', () => {
    expect(
      formatTable([
        ['A', 'LONG HEADING'],
        ['wide cell', ''],
      ]),
    ).toStrictEqual(['A          LONG HEADING', 'wide cell'].join('\n'));
  });

  it('treats a missing cell as empty', () => {
    expect(formatTable([['a', 'b'], ['c']])).toStrictEqual(['a  b', 'c'].join('\n'));
  });

  it('returns an empty string for no rows', () => {
    expect(formatTable([])).toBe('');
  });
});

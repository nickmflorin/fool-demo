import { describe, expect, it } from 'vitest';

import { readable } from '../../mission-control/src/words.ts';

describe('readable', () => {
  it('keeps the words of a link and drops its address', () => {
    expect(readable('See [the review](https://example.com/pull/11).')).toBe('See the review.');
  });

  it("shows a table's rows as their cells, with no rule under the header", () => {
    expect(readable('| File | Fix |\n| --- | :-: |\n| `a.mts` | round |')).toBe(
      'File · Fix\n`a.mts` · round',
    );
  });

  it('drops a code fence and keeps what it holds', () => {
    expect(readable('```ts\nconst a = 1;\n```')).toBe('const a = 1;');
  });

  it('leaves out a pictograph a terminal draws two cells wide', () => {
    expect(readable('a 🟠 fix in a.mts, ✅ done')).toBe('a fix in a.mts, ✓ done');
  });

  it('leaves out the color codes a command printed', () => {
    expect(readable('^[[96m./a.mts^[[0m:^[[93m14^[[0m')).toBe('./a.mts:14');
  });

  it('leaves plain text, its numbers and its marks as they are', () => {
    const text = '#11 → 3 files · ✓ 2 * 3 [x]\n\n- one\n---';
    expect(readable(text)).toBe(text);
  });
});

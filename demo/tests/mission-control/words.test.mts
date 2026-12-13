import { describe, expect, it } from 'vitest';

import { readable, withoutMachine } from '../../mission-control/src/words.ts';

describe('readable', () => {
  it('keeps the words of a link and drops its address', () => {
    expect(readable('See [the review](https://example.com/pull/11).')).toBe('See the review.');
  });

  it('names a pull request by its number', () => {
    expect(readable('It is open: https://github.com/larder/larder/pull/108')).toBe(
      'It is open: #108',
    );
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

describe('withoutMachine', () => {
  const checkout = '/Users/someone/.local/share/fool-demo/live/someone/fool-demo';

  it.each([
    [`git -C ${checkout}/.claude/worktrees/97-reorder diff a...b`, 'git diff a...b'],
    [`cat ${checkout}/packages/pantry/a.mts`, 'cat packages/pantry/a.mts'],
    [`cat ${checkout}/.claude/worktrees/97-reorder/a.mts`, 'cat a.mts'],
    ['ls /Users/someone/Downloads', 'ls ~/Downloads'],
    ['git diff -- packages/pantry', 'git diff -- packages/pantry'],
  ])('tells "%s" as "%s"', (given, shown) => {
    expect(withoutMachine(given)).toBe(shown);
  });
});

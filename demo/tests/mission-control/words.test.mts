import { describe, expect, it } from 'vitest';

import { readable, withoutHome } from '../../mission-control/src/words.ts';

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

describe('withoutHome', () => {
  const checkout = '/Users/someone/.local/share/demo/live/nick/larder';

  it.each([
    ['a git command', `git -C ${checkout}/.claude/worktrees/97-fix diff a...b`, 'git diff a...b'],
    ['a git command cut short', 'Running git -C /Users/someone/.local/sha…', 'Running git…'],
    [
      'a file of a worktree',
      `I changed \`${checkout}/.claude/worktrees/97-fix/src/a.mts\`.`,
      'I changed `src/a.mts`.',
    ],
    ['a file of a checkout', `reads ${checkout}/src/a.mts`, 'reads src/a.mts'],
    ['a file outside one', 'reads /home/someone/notes/a.md, b.md', 'reads a.md, b.md'],
    ['a home folder', 'ls /Users/someone', 'ls ~'],
    ['a folder of sessions', 'ls ~/.claude/projects/-Users-someone-repos', 'ls ~'],
  ])('leaves no folder of the machine in %s', (_case, text, expected) => {
    expect(withoutHome(text)).toBe(expected);
  });

  it.each(['packages/pantry/src/a.mts', '/code-review', 'https://example.com/home/a', '1/2 done'])(
    'leaves "%s" as it is',
    text => {
      expect(withoutHome(text)).toBe(text);
    },
  );
});

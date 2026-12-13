import { describe, expect, it } from 'vitest';

import { withoutMachineIn } from '../../mission-control/src/state.ts';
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
  const liveCheckout = '/Users/someone/.local/share/fool-demo/live/someone/fool-demo';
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
    [
      'a scratch file',
      'reads /tmp/fool-demo-5xLiwZ/claude-501/review-119/rules-1.md',
      'reads review-119/rules-1.md',
    ],
    ['a scratch folder', 'ls /private/tmp/claude/review-107/', 'ls review-107/'],
    ['a scratch file of no run', 'cat /tmp/pr-109-body.md', 'cat pr-109-body.md'],
    ['a scratch path cut short', 'ls /tmp/fool-demo-5xLi…', 'ls …'],
    ['a scratch path cut later', 'cat /tmp/fool-demo-5xLiwZ/claude-5…', 'cat …'],
    ['a folder of sessions', 'ls ~/.claude/projects/-Users-someone-repos', 'ls ~'],
  ])('leaves no folder of the machine in %s', (_case, text, expected) => {
    expect(withoutMachine(text)).toBe(expected);
  });

  it.each(['packages/pantry/src/a.mts', '/code-review', 'https://example.com/home/a', '1/2 done'])(
    'leaves "%s" as it is',
    text => {
      expect(withoutMachine(text)).toBe(text);
    },
  );

  it.each([
    [`git -C ${liveCheckout}/.claude/worktrees/97-reorder diff a...b`, 'git diff a...b'],
    [`cat ${liveCheckout}/packages/pantry/a.mts`, 'cat packages/pantry/a.mts'],
    [`cat ${liveCheckout}/.claude/worktrees/97-reorder/a.mts`, 'cat a.mts'],
    ['ls /Users/someone/Downloads', 'ls Downloads'],
    ['git diff -- packages/pantry', 'git diff -- packages/pantry'],
  ])('tells "%s" as "%s"', (given, shown) => {
    expect(withoutMachine(given)).toBe(shown);
  });
});

describe('withoutMachineIn', () => {
  it("leaves no folder of the machine in an agent's report", () => {
    const told = withoutMachineIn({
      at: '2026-12-12T20:00:00.000Z',
      id: 'writer',
      kind: 'node.ended',
      seq: 1,
      source: 'sessions',
      state: 'done',
      summary: 'I changed `/Users/someone/larder/.claude/worktrees/97-fix/src/a.mts`.',
    });
    expect(told).toHaveProperty('summary', 'I changed `src/a.mts`.');
  });
});

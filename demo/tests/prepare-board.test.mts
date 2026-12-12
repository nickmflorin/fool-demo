import { describe, expect, it } from 'vitest';

import type { Line } from '../scenario/types.mts';

import { preparedBoardOf } from '../scenario/prepare-board.mts';

const step = (id: string, state: 'done' | 'started', detail?: string): Line => ({
  ...(detail === undefined ? {} : { detail }),
  id,
  kind: 'step',
  label: id,
  state,
});

describe('preparedBoardOf', () => {
  it('returns what was closed, deleted and filed', () => {
    expect(
      preparedBoardOf([
        step('close-pull-request:8', 'done'),
        step('delete-branch:feat/8-boundary', 'done'),
        step('close-issue:2', 'done'),
        step('move-main', 'done', 'main is already at the base'),
        step('issue:low-stock-boundary', 'done', '#10'),
        { kind: 'done', summary: 'Reset and seeded.' },
      ]),
    ).toStrictEqual({
      closedIssues: [2],
      closedPullRequests: [8],
      deletedBranches: ['feat/8-boundary'],
      filedIssues: [{ key: 'low-stock-boundary', number: 10 }],
      summary: 'Reset and seeded.',
    });
  });

  it.each<[string, readonly Line[], object]>([
    [
      'a check that failed before any change, with its own fix',
      [{ error: 'A run is being recorded.', fix: 'Stop it.', kind: 'failed' }],
      { fix: 'Stop it.', isBoardChanged: false, message: 'A run is being recorded.' },
    ],
    [
      'a failure that names its own cause, without guessing at another',
      [{ error: 'The fake is not up. Run: github fake up', kind: 'failed' }],
      {
        fix: 'Fix what the message names, then run it again.',
        isBoardChanged: false,
        message: 'The fake is not up. Run: github fake up',
      },
    ],
    [
      'a step that failed partway',
      [step('close-issue:2', 'started'), { error: 'HTTP 502', kind: 'failed' }],
      {
        fix: 'Run it again: it finishes what is left.',
        isBoardChanged: true,
        message: 'HTTP 502',
      },
    ],
    [
      'a command that printed nothing',
      [],
      { isBoardChanged: false, message: 'The command ended without a result.' },
    ],
  ])('throws %s', (_case, lines, expected) => {
    expect(() => preparedBoardOf(lines)).toThrow(expect.objectContaining(expected));
  });
});

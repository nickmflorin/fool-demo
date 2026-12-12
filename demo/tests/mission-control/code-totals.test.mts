import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';
import type { BoardState } from '../../mission-control/src/state.ts';

import { drawCodeTotals } from '../../mission-control/src/render/codepipe.ts';
import { initialDesk } from '../../mission-control/src/render/context.ts';
import { Grid } from '../../mission-control/src/render/grid.ts';
import { foldEntries } from '../../mission-control/src/state.ts';
import { createWorld } from '../../sim/index.mts';
import { runUntil } from '../sim/helpers.mts';

type BodyOf<K extends RunEventBody['kind']> = Extract<RunEventBody, { kind: K }>;

const boardOf = (events: readonly RunEvent[]): BoardState =>
  foldEntries(
    events.map((event, index) => ({ displayAt: index, event, logAt: index })),
    events.length,
  );

const boardAfter = (...bodies: RunEventBody[]): BoardState =>
  boardOf(
    bodies.map((body, index) => ({
      ...body,
      at: new Date(Date.UTC(2026, 11, 12, 10, index)).toISOString(),
      seq: index,
      source: 'github',
    })),
  );

/**
 * Draws the totals in a panel of their own and returns its three lists, the stages, the tools and
 * the pull requests, each row as its words with one space between them.
 */
const totalsOf = (state: BoardState, rows: number, cols = 30): string[][] => {
  const grid = new Grid(cols, rows);
  drawCodeTotals(
    grid,
    {
      cols: grid.cols,
      desk: initialDesk(),
      display: 0,
      displayDuration: 0,
      factor: 1,
      focused: false,
      paused: false,
      rows,
      runClock: 0,
      runDuration: 0,
      selected: null,
      show: { active: 'run', at: 0, duration: 0, local: 0, segments: [] },
      speed: 1,
      state,
    },
    { h: rows, w: grid.cols, x: 0, y: 0 },
  );
  return grid
    .toPlain()
    .replace(/^THE RUN.*\n/, '')
    .split(/\n\s*\n/)
    .map(list =>
      list
        .split('\n')
        .map(row => row.trim().replaceAll(/\s+/g, ' '))
        .filter(row => row !== ''),
    )
    .filter(list => list.length > 0);
};

const sumOf = (list: readonly string[]): number =>
  list.reduce((sum, row) => sum + Number(/(\d+) (?:fixed|open)$/.exec(row)?.[1] ?? 0), 0);

const pull = (pullRequest: number): BodyOf<'pr.state'> => ({
  author: 'nick',
  base: 'main',
  behindBase: 0,
  checks: 'pending',
  children: [],
  conflict: '',
  head: 'feat/spec',
  isDraft: false,
  isOwn: true,
  issue: null,
  kind: 'pr.state',
  leftOpen: false,
  merged: true,
  pullRequest,
  review: 'approved',
  title: 'A change',
  unresolvedThreads: 0,
});

const writer = (agentId: string, pullRequest: number): RunEventBody[] => [
  {
    agentId,
    agentType: 'code-fixer',
    description: 'Writes a change',
    issue: null,
    kind: 'agent.launched',
    model: 'sonnet',
    pullRequest,
  },
  { agentId, file: 'src/a.ts', kind: 'code.written', lines: 3, stage: 'written', tool: 'Write' },
];

const raised = (
  id: string,
  found: Pick<BodyOf<'finding.raised'>, 'agentId' | 'stage' | 'tool'>,
): BodyOf<'finding.raised'> => ({
  ...found,
  file: 'src/a.ts',
  id,
  kind: 'finding.raised',
  line: 1,
  message: 'a problem',
  rule: 'a-rule',
  severity: 'error',
});

const fixed = (id: string): BodyOf<'finding.fixed'> => ({
  agentId: null,
  by: 'agent',
  id,
  kind: 'finding.fixed',
  stage: 'ci',
});

const failedCi = (pullRequest: number): BodyOf<'check.run'> => ({
  agentId: null,
  check: 'ci',
  kind: 'check.run',
  pullRequest,
  stage: 'ci',
  state: 'failed',
});

describe('the totals of what the checks caught', () => {
  it('count what CI found under the pull request whose CI failed', () => {
    const ci = { agentId: null, stage: 'ci', tool: 'tests' } as const;
    const board = boardAfter(
      pull(11),
      pull(12),
      ...writer('a', 11),
      ...writer('b', 12),
      raised('lint', { agentId: 'a', stage: 'stop', tool: 'eslint' }),
      failedCi(12),
      raised('first', ci),
      raised('second', ci),
      failedCi(11),
      raised('third', ci),
      ...['lint', 'first', 'second', 'third'].map(fixed),
    );
    expect(totalsOf(board, 24).at(2)).toStrictEqual(['■ #11 2 fixed', '■ #12 2 fixed']);
  });

  it('keep a count of two digits whole in the panel of a 200-column terminal', () => {
    const ids = Array.from({ length: 12 }, (_, index) => `finding-${index}`);
    const board = boardAfter(
      pull(11),
      ...writer('a', 11),
      ...ids.map(id => raised(id, { agentId: 'a', stage: 'commit', tool: 'typescript' })),
      ...ids.map(fixed),
    );
    const lists = totalsOf(board, 24, 22);
    expect(lists.at(0)).toContain('✓ commit hook 12 fixed');
    expect(lists.slice(1)).toStrictEqual([['✓ TypeScript 12 fixed'], ['■ #11 12 fixed']]);
  });

  describe('of a whole run', () => {
    const world = createWorld({ mode: 'autonomous', profile: 'dev', scenario: 'team', seed: 7 });
    const board = boardOf(runUntil(world, () => world.finished, 12_000) as RunEvent[]);
    const count = Object.keys(board.activity.findings).length;

    it('hold something CI found, so the sums have it to lose', () => {
      expect(
        Object.values(board.activity.findings).some(({ agentId }) => agentId === null),
      ).toBeTruthy();
    });

    it.each([
      ['every pull request has a row', 40, false],
      ['some pull requests share the last row', 16, true],
    ])('add up to one number by stage, tool and pull request where %s', (_label, rows, isCut) => {
      const lists = totalsOf(board, rows);
      expect(lists.map(sumOf)).toStrictEqual([count, count, count]);
      expect(lists.at(2)?.some(row => row.startsWith('…'))).toBe(isCut);
    });
  });
});

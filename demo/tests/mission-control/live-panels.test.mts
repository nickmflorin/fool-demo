import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';
import type { Desk, FrameContext } from '../../mission-control/src/render/context.ts';

import { initialDesk } from '../../mission-control/src/render/context.ts';
import { drawDesk } from '../../mission-control/src/render/desk.ts';
import { Grid } from '../../mission-control/src/render/grid.ts';
import { foldEntries } from '../../mission-control/src/state.ts';

const Session = 'nick/orchestrator';

const Sizes = [
  { cols: 220, rows: 64 },
  { cols: 200, rows: 58 },
] as const;

/**
 * Defines a live run as its log tells it: the sessions and agents are nodes, and no agent is ever
 * launched by name.
 */
const Opening: readonly RunEventBody[] = [
  ...['nick', 'teammate'].map(
    (developer): RunEventBody => ({
      depth: 0,
      developer,
      id: `${developer}/orchestrator`,
      kind: 'node.started',
      label: 'talks to Claude',
      name: `${developer} · orchestrator`,
      node: 'session',
      parent: null,
    }),
  ),
  { id: Session, kind: 'node.state', state: 'running' },
];

const wrote = (file: string): RunEventBody => ({
  agentId: Session,
  file,
  kind: 'code.written',
  lines: 0,
  stage: 'written',
  tool: 'Edit',
});

const stepped = (step: 'check' | 'push', text: string): RunEventBody => ({
  id: Session,
  kind: 'node.step',
  state: 'done',
  step,
  text,
});

const checked = (state: 'failed' | 'passed'): RunEventBody => ({
  agentId: Session,
  check: 'lint',
  kind: 'check.run',
  pullRequest: null,
  stage: 'commit',
  state,
});

const Landed: readonly RunEventBody[] = [
  wrote('packages/units/src/quantity.mts'),
  stepped('check', 'committed: fix/1-reorder'),
  stepped('push', 'pushed fix/1-reorder'),
];

/**
 * Draws the panels of a live run after these events and returns the frame's rows as text.
 */
const panelsAfter = (
  bodies: readonly RunEventBody[],
  size: Pick<FrameContext, 'cols' | 'rows'> = Sizes[0],
  {
    desk = initialDesk(),
    isRealTime = true,
  }: Partial<Pick<FrameContext, 'desk' | 'isRealTime'>> = {},
): string[] => {
  const events = [...Opening, ...bodies].map(
    (body, index): RunEvent => ({
      ...body,
      at: new Date(Date.UTC(2026, 11, 12, 10, 0, index)).toISOString(),
      seq: index,
      source: 'sessions',
    }),
  );
  const grid = new Grid(size.cols, size.rows);
  drawDesk(grid, {
    ...size,
    conversation: true,
    desk,
    display: events.length,
    displayDuration: events.length,
    factor: 1,
    focused: false,
    isRealTime,
    mode: 'manual',
    paused: false,
    runClock: events.length,
    runDuration: events.length,
    selected: null,
    show: { active: 'run', at: 0, duration: 0, local: 0, segments: [] },
    speed: 1,
    state: foldEntries(
      events.map((event, index) => ({ displayAt: index, event, logAt: index })),
      events.length,
    ),
  });
  return grid.toPlain().split('\n');
};

/**
 * Defines a terminal too small for the guardrails, which lists one writer's checks in their place.
 */
const Small = { cols: 170, rows: 56 } as const;

const rowWith = (rows: readonly string[], words: string): string =>
  rows.find(row => row.includes(words)) ?? '';

describe.each(Sizes)('the panels of a live run at $cols columns', size => {
  it('run the guardrails of a developer’s own session into its commit', () => {
    const rows = panelsAfter(Landed, size);
    expect(rowWith(rows, 'quantity.mts  ')).toMatch(/✓ written +.*✓ format, lint, spelling/);
    expect(rowWith(rows, '▶ ✓ COMMITTED')).toMatch(/✓ pushed/);
  });

  it('keep the name and the time of an agent whose report is long', () => {
    const rows = panelsAfter(
      [
        {
          depth: 1,
          developer: 'nick',
          id: 'agent-1',
          kind: 'node.started',
          label: 'Write specs',
          name: 'test-writer',
          node: 'agent',
          parent: Session,
        },
        {
          id: 'agent-1',
          kind: 'node.ended',
          state: 'done',
          summary: 'All edits are applied and nothing was run, as the brief asked of me. '.repeat(
            3,
          ),
        },
      ],
      size,
      { desk: { ...initialDesk(), focus: 'tree', level: 'panel', tabs: { tree: 0 } } },
    );
    expect(rowWith(rows, 'All edits')).toMatch(/✓ ● test-writer +All edits .*… \d+s /);
  });
});

describe('the panels of a live run', () => {
  it('show the checks on what a developer’s own session wrote', () => {
    const rows = panelsAfter(Landed, Small);
    expect(rowWith(rows, '◉ nick the session itself')).not.toBe('');
    expect(rowWith(rows, 'write gate')).toMatch(/✓ write gate +clean/);
    expect(rowWith(rows, 'commit hook')).toMatch(/✓ commit hook +clean/);
    expect(rowWith(rows, '· CI ')).toMatch(/· CI +waits/);
  });

  it('do not call an earlier commit the check of a write that came after it', () => {
    expect(
      rowWith(panelsAfter([...Landed, wrote('packages/units/src/mass.mts')], Small), 'commit hook'),
    ).toMatch(/· commit hook +waits/);
  });

  it.each([
    ['refuses a commit', [checked('failed')], '✗ commit hook failing'],
    ['passes it on a second try', [checked('failed'), checked('passed')], '✓ commit hook clean'],
    [
      'lets it land without running again',
      [checked('failed'), stepped('check', 'committed: fix/1-reorder')],
      '✓ commit hook clean',
    ],
    ['refuses the one after it', [...Landed, checked('failed')], '✗ commit hook failing'],
    [
      'refused what has been rewritten since',
      [checked('failed'), wrote('packages/units/src/mass.mts')],
      '· commit hook waits',
    ],
  ])('say where a check %s', (_label, bodies, words) => {
    expect(
      rowWith(
        panelsAfter([wrote('packages/units/src/quantity.mts'), ...bodies], Small),
        'commit hook',
      ).replaceAll(/ +/g, ' '),
    ).toContain(words);
  });

  it('take no file outside the checkout for code', () => {
    expect(rowWith(panelsAfter([wrote('/tmp/pr-body.md')], Small), 'No code written yet')).not.toBe(
      '',
    );
    expect(panelsAfter([wrote('/tmp/pr-body.md')]).join('')).not.toContain('pr-body.md');
  });

  it('count the developers’ own sessions', () => {
    expect(panelsAfter([]).at(0)).toContain('2 sessions');
  });

  it.each<[string, string, Partial<Desk>]>([
    ['offer a speed only where the run is simulated', '+ - speed', {}],
    [
      'send six reviewers only where the run is simulated',
      'six reviewers',
      { focus: 'chart', level: 'panel' },
    ],
  ])('%s', (_label, words, opened) => {
    const rowAt = (isRealTime: boolean): string =>
      rowWith(
        panelsAfter([], Sizes[0], { desk: { ...initialDesk(), ...opened }, isRealTime }),
        words,
      );

    expect(rowAt(true)).toBe('');
    expect(rowAt(false)).not.toBe('');
  });
});

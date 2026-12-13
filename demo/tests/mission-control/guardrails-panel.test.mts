import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';
import type { Desk } from '../../mission-control/src/render/context.ts';

import { initialDesk } from '../../mission-control/src/render/context.ts';
import { drawDesk } from '../../mission-control/src/render/desk.ts';
import { Grid } from '../../mission-control/src/render/grid.ts';
import { foldEntries } from '../../mission-control/src/state.ts';

const agentId = 'nick/code';

const sessionId = 'nick/issue-4';

const file = 'packages/pantry/src/reorder.mts';

const specFile = 'packages/pantry/tests/reorder.test.mts';

const Cast: readonly RunEventBody[] = [
  ...['nick', 'teammate'].map(
    (developer): RunEventBody => ({
      depth: 0,
      developer,
      id: developer,
      kind: 'node.started',
      label: 'talks to Claude',
      name: `${developer} · orchestrator`,
      node: 'session',
      parent: null,
    }),
  ),
  {
    depth: 1,
    developer: 'nick',
    id: sessionId,
    kind: 'node.started',
    label: 'feat/4-low-stock',
    name: '#4 Low-stock boundary',
    node: 'session',
    parent: 'nick',
  },
  ...['planned-code-writer', 'test-writer'].map(
    (name): RunEventBody => ({
      depth: 2,
      developer: 'nick',
      id: name === 'test-writer' ? 'nick/tests' : agentId,
      kind: 'node.started',
      label: 'issue #4',
      name,
      node: 'agent',
      parent: sessionId,
    }),
  ),
];

const Held: RunEventBody = {
  agentId,
  file,
  id: 'hold-1',
  kind: 'gate.held',
  rules: [{ id: 'code-quality/error-handling/custom-errors', title: 'Custom Errors' }],
};

const wrote = (writer: string, path: string): RunEventBody => ({
  added: 6,
  agentId: writer,
  excerpt: ['-const isLow = stock < threshold;', '+const isLow = stock <= threshold;'],
  file: path,
  kind: 'code.written',
  lines: 8,
  removed: 2,
  stage: 'written',
  tool: 'Edit',
});

const frameOn = (desk: Desk, bodies: readonly RunEventBody[]): string[] => {
  const entries = [...Cast, ...bodies].map((body, index) => {
    const event: RunEvent = {
      ...body,
      at: new Date(Date.UTC(2026, 11, 12, 10, 0, index)).toISOString(),
      seq: index,
      source: 'sessions',
    };
    return { displayAt: index, event, logAt: index };
  });
  const grid = new Grid(213, 63);
  drawDesk(grid, {
    cols: 213,
    conversation: true,
    desk,
    display: entries.length,
    displayDuration: entries.length,
    factor: 1,
    focused: false,
    isRealTime: true,
    mode: 'manual',
    paused: false,
    rows: 63,
    runClock: entries.length,
    runDuration: entries.length,
    selected: null,
    show: { active: 'run', at: 0, duration: 0, local: 0, segments: [] },
    speed: 1,
    state: foldEntries(entries, entries.length),
  });
  return grid.toPlain().split('\n');
};

const frameAfter = (...bodies: RunEventBody[]): string[] => frameOn(initialDesk(), bodies);

const rowWith = (rows: readonly string[], words: string): string =>
  rows.find(row => row.includes(words)) ?? '';

describe('the guardrails panel', () => {
  it('names each agent at work over the files it writes', () => {
    const rows = frameAfter(wrote(agentId, file), wrote('nick/tests', specFile));

    const nameAt = (name: string): number => rows.findIndex(row => row.includes(`│ ● ${name}`));
    expect(rowWith(rows, '■ NICK  ◉')).toContain('#4 Low-stock boundary');
    expect(nameAt('planned-code-writer')).toBeGreaterThan(0);
    expect(rows[nameAt('planned-code-writer') + 1]).toContain('reorder.mts');
    expect(rows[nameAt('test-writer') + 1]).toContain('reorder.test.mts');
  });

  it('runs the files of every agent into the one commit of their session', () => {
    const rows = frameAfter(wrote(agentId, file), wrote('nick/tests', specFile), {
      agentId: sessionId,
      files: [file, specFile],
      findings: 0,
      id: 'commit-1',
      kind: 'commit.run',
      restaged: [],
      sha: '312d31c0',
      state: 'committed',
    });
    expect(rowWith(rows, '■ NICK  ◉')).toContain('2 files ━▶ 1 commit');
    expect(rowWith(rows, 'COMMITTED 312d31c')).not.toBe('');
  });

  it('follows the doc blocks from the agent that left them to the one that writes them', () => {
    const owed = (writer: string, now: number): RunEventBody => ({
      agentId: writer,
      developer: 'nick',
      files: 1,
      kind: 'owed.changed',
      now,
      what: 'doc-blocks',
    });

    const left = [wrote(agentId, file), owed(agentId, 3)];
    expect(rowWith(frameAfter(...left), 'doc blocks owed')).toContain(
      '■■■ 3  left by ● planned-code-writer',
    );
    expect(rowWith(frameAfter(...left, owed('nick/tests', 0)), 'doc blocks owed')).toContain(
      '□□□ 0 of 3  written by ● test-writer',
    );
  });

  it('tells of a doc block the gate refused, and who writes it', () => {
    const frame = frameAfter(wrote(agentId, file), {
      agentId,
      file,
      id: 'prose-1',
      kind: 'prose.deferred',
      text: `PROSE DEFERRED: this write to ${file} adds a comment or a JSDoc block`,
    }).join('\n');
    expect(frame).toContain('reorder.mts: doc block left to the prose writer');
  });

  it('counts a held agent beside those running', () => {
    const frame = frameAfter(Held, { id: agentId, kind: 'node.state', state: 'held' });
    expect(rowWith(frame, 'MOTLEY')).toMatch(/1 agent running +1 held/);
    expect(rowWith(frameAfter(), 'agents running')).not.toContain('held');
  });

  it('names the view in the footer, with the keys to the other two', () => {
    const footer = frameAfter().at(-1);
    expect(footer).toContain('Conversations › Diagnostics');
    expect(footer).toMatch(/tab agents.*← conversations/);
  });

  it('gives the rows to the change whose commit is refused, over one longer at work', () => {
    const later = 'nick/issue-5';
    const rows = frameAfter(
      wrote(agentId, file),
      {
        depth: 1,
        developer: 'nick',
        id: later,
        kind: 'node.started',
        label: 'feat/5-units',
        name: '#5 Grams to ounces',
        node: 'session',
        parent: 'nick',
      },
      wrote(later, 'packages/units/src/quantity.mts'),
      {
        agentId: later,
        files: ['packages/units/src/quantity.mts'],
        findings: 1,
        id: 'commit-5',
        kind: 'commit.run',
        restaged: [],
        sha: null,
        state: 'refused',
      },
    );
    expect(rowWith(rows, '■ NICK  ◉')).toContain('#5 Grams to ounces');
  });

  it('draws the commit of a change where the panel fills the screen', () => {
    const rows = frameOn({ ...initialDesk(), focus: 'code', level: 'panel' }, [
      wrote(agentId, file),
      {
        agentId: sessionId,
        files: [file],
        findings: 0,
        id: 'commit-4',
        kind: 'commit.run',
        restaged: [],
        sha: 'c9c97ec',
        state: 'committed',
      },
    ]);
    expect(rowWith(rows, 'COMMITTED')).toContain('COMMITTED c9c97ec');
    expect(rowWith(rows, 'SKILL FLOW')).toBe('');
  });

  it('shows a developer with no code yet the plan that waits for them, agents and all', () => {
    const planning = 'nick/plan';
    const rows = frameAfter(
      {
        depth: 1,
        developer: 'nick',
        id: planning,
        kind: 'node.started',
        label: '#4 Low-stock boundary',
        name: 'issue-planning',
        node: 'skill',
        parent: 'nick',
      },
      {
        developer: 'nick',
        id: planning,
        issue: 4,
        kind: 'chat.plan',
        lines: ['Plan for #4', 'Files', 'Tests', 'Agents', '- test-writer: pantry.test.mts'].map(
          text => ({ isChanged: false, text }),
        ),
        revision: 0,
      },
      { id: planning, kind: 'node.state', state: 'held' },
    );
    expect(rowWith(rows, '■ NICK')).toContain('⏸ no code before this plan is approved');
    expect(rowWith(rows, 'test-writer: pantry')).toContain('│ ');
  });

  it('keeps the legend of the marks on screen', () => {
    expect(rowWith(frameAfter(), 'SKILL FLOW')).toContain('◉ session  ● agent  ◆ skill  § rule');
  });

  it('shows the rule a write waits on, and what its card asks', () => {
    const frame = frameAfter(Held).join('\n');
    expect(frame).toContain('HELD 0 of 1 read: Custom Errors');
    expect(frame).toContain('§ Custom Errors');
    expect(frame).toContain('HOLDS reorder.mts');
    expect(frame).toContain('There is one class per thing a caller');
  });

  it('shows the lines the last write changed', () => {
    const rows = frameAfter(wrote(agentId, file));
    expect(rowWith(rows, 'reorder.mts  ')).toContain('+6 −2');
    expect(rowWith(rows, 'const isLow = stock <= threshold;')).not.toBe('');
  });

  it('keeps no lane for a check the log never tells of', () => {
    const frame = frameAfter(wrote(agentId, file)).join('\n');
    expect(frame).toContain('AT COMMIT');
    expect(frame).not.toContain('BACKGROUND JUDGE');
  });
});

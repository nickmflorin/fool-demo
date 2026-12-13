import { describe, expect, it } from 'vitest';

import type { NodeKind, RunEvent, RunEventBody } from '../../mission-control/src/events.ts';

import { drawAgentsView } from '../../mission-control/src/render/agents-view.ts';
import { initialDesk } from '../../mission-control/src/render/context.ts';
import { Grid } from '../../mission-control/src/render/grid.ts';
import { foldEntries } from '../../mission-control/src/state.ts';

const started = (
  id: string,
  node: NodeKind,
  parent: null | string,
  { developer = 'nick', label, name = id }: { developer?: string; label?: string; name?: string },
): RunEventBody => ({
  depth: 0,
  developer,
  id,
  kind: 'node.started',
  label,
  name,
  node,
  parent,
});

const ended = (id: string): RunEventBody => ({ id, kind: 'node.ended', state: 'done' });

const opened = (pullRequest: number, author: string): RunEventBody => ({
  author,
  base: 'main',
  behindBase: null,
  checks: 'none',
  children: [],
  conflict: '',
  head: `fix/${pullRequest}`,
  isDraft: false,
  isOwn: author === 'nick',
  issue: null,
  kind: 'pr.state',
  leftOpen: false,
  merged: false,
  pullRequest,
  review: 'none',
  title: 'Flag an item at its threshold',
  unresolvedThreads: 0,
});

const Sessions: readonly RunEventBody[] = [
  started('nick/root', 'session', null, { name: 'Nick' }),
  started('teammate/root', 'session', null, { developer: 'teammate', name: 'Teammate' }),
];

/**
 * Draws the agents view after these events and returns the frame as text.
 */
const frameAfter = (bodies: readonly RunEventBody[]): string => {
  const events = [...Sessions, ...bodies].map(
    (body, index): RunEvent => ({
      ...body,
      at: new Date(Date.UTC(2026, 11, 12, 10, 0, index)).toISOString(),
      seq: index,
      source: 'sessions',
    }),
  );
  const size = { cols: 213, rows: 63 };
  const grid = new Grid(size.cols, size.rows);
  drawAgentsView(grid, {
    ...size,
    conversation: true,
    desk: { ...initialDesk(), view: 'agents' },
    display: events.length,
    displayDuration: events.length,
    factor: 1,
    focused: false,
    isRealTime: true,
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
  return grid.toPlain();
};

const reviewBy = (developer: string, pullRequest: number): RunEventBody =>
  started(`${developer}/review`, 'skill', `${developer}/root`, {
    developer,
    label: String(pullRequest),
    name: 'pr-peer-reviewing',
  });

describe('a review of the colleague’s pull request, in the agents view', () => {
  const finished = Array.from({ length: 9 }, (_skill, index) => `done-${index}`).flatMap(id => [
    started(id, 'skill', 'nick/root', { label: '11', name: 'pr-addressing' }),
    ended(id),
  ]);

  it('names the pull request in full beside the boxes of the author’s own work', () => {
    const frame = frameAfter([
      opened(11, 'nick'),
      ...finished,
      reviewBy('teammate', 11),
      started('self', 'skill', 'nick/root', { label: '13', name: 'pr-self-reviewing' }),
      started('built-in', 'skill', 'self', { label: '13', name: 'code-review' }),
      started('reader', 'agent', 'built-in', { label: '/code-review', name: 'general-purpose' }),
      started('lead', 'agent', 'self', { label: 'Review of rounding', name: 'pr-reviewer' }),
    ]);
    expect(frame).toContain('reviews #11');
  });

  it('names both where each developer reviews the other’s', () => {
    const frame = frameAfter([
      opened(11, 'nick'),
      opened(12, 'teammate'),
      reviewBy('teammate', 11),
      reviewBy('nick', 12),
      started('writer', 'agent', 'nick/review', { label: 'Round it', name: 'code-fixer' }),
    ]);
    expect(frame).toContain('reviews #11');
    expect(frame).toContain('reviews #12');
  });
});

describe('an agent in the agents view', () => {
  it('counts a rule once where the log tells its hold twice', () => {
    const hold: RunEventBody = {
      agentId: 'writer',
      file: 'src/reorder.mts',
      id: 'hold-1',
      kind: 'gate.held',
      rules: ['one', 'two', 'three', 'four'].map(id => ({ id, title: `Rule ${id}` })),
    };
    const frame = frameAfter([
      started('writer', 'agent', 'nick/root', { label: 'Round it', name: 'code-fixer' }),
      hold,
      hold,
      { detail: 'write gate · 4 rules', id: 'writer', kind: 'node.state', state: 'held' },
    ]);
    expect(frame).toContain('and 3 more rules');
  });

  it('tells its work without the number its review already gives', () => {
    const frame = frameAfter([
      started('review', 'skill', 'nick/root', { label: '11', name: 'pr-self-reviewing' }),
      started('lead', 'agent', 'review', { label: 'PR 11: rules slice 1', name: 'pr-reviewer' }),
      started('other', 'agent', 'review', { label: 'Issue 12: round it', name: 'code-fixer' }),
    ]);
    expect(frame).toMatch(/[┃│] \S+ Rules slice 1/);
    expect(frame).toContain('Issue 12: round it');
    expect(frame).not.toContain('PR 11:');
  });
});

import { describe, expect, it } from 'vitest';

import type { RunEvent } from '../../mission-control/src/events.ts';

import { initialState, reduce } from '../../mission-control/src/state.ts';
import { waiting } from '../../mission-control/src/tree.ts';

type Told = Record<string, unknown> & { kind: RunEvent['kind'] };

const started = (id: string, node: string, parent: null | string) =>
  ({
    depth: 0,
    developer: 'nick',
    id,
    kind: 'node.started',
    name: id,
    node,
    parent,
  }) as const;

const held = (id: string) =>
  [
    { id, kind: 'node.step', state: 'held', step: 'gate', text: 'write held: plan.md → 4 rules' },
    { detail: 'write gate · 4 rules', id, kind: 'node.state', state: 'held' },
  ] as const;

const isWaiting = (events: readonly Told[]): boolean =>
  waiting(
    events.reduce(
      (state, event, index) =>
        reduce(
          state,
          { at: '2026-12-12T20:00:00.000Z', seq: index, source: 'sessions', ...event } as RunEvent,
          index,
          index,
        ),
      initialState(),
    ).tree,
    'root',
  );

describe('a write held and never released', () => {
  const root = started('root', 'session', null);
  const skill = started('skill', 'skill', 'root');
  const writer = started('writer', 'agent', 'skill');

  it('waits while nothing else has happened', () => {
    expect(isWaiting([root, skill, ...held('root')])).toBe(true);
  });

  it('is over once its session hands the work to an agent', () => {
    expect(isWaiting([root, skill, ...held('root'), writer])).toBe(false);
  });

  it('is over once its agent ends', () => {
    expect(
      isWaiting([
        root,
        skill,
        writer,
        ...held('writer'),
        { id: 'writer', kind: 'node.ended', state: 'done' },
      ]),
    ).toBe(false);
  });

  it('is over once its session has nothing to do', () => {
    expect(
      isWaiting([root, ...held('root'), { id: 'root', kind: 'node.state', state: 'queued' }]),
    ).toBe(false);
  });
});

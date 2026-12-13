import { expect } from 'vitest';

import type { SimEvent } from '../../sim/events.mts';
import type { World } from '../../sim/types.mts';

export type Started = Extract<SimEvent, { kind: 'node.started' }>;

/**
 * Ticks a world until `done` holds or `limit` run seconds pass, and returns the events.
 */
export const runUntil = (world: World, done: () => boolean, limit = 8000): SimEvent[] => {
  const events: SimEvent[] = [];
  const end = world.time + limit;
  while (!done() && world.time < end) {
    events.push(...world.tick(1));
  }
  return events;
};

export const run = (world: World, seconds: number): SimEvent[] =>
  runUntil(world, () => false, seconds);

export const startedOf = (events: readonly SimEvent[]): Started[] =>
  events.filter((event): event is Started => event.kind === 'node.started');

export const eventsOf = <K extends SimEvent['kind']>(
  events: readonly SimEvent[],
  kind: K,
): Extract<SimEvent, { kind: K }>[] =>
  events.filter((event): event is Extract<SimEvent, { kind: K }> => event.kind === kind);

export const childrenOf = (events: readonly SimEvent[], parent: string): Started[] =>
  startedOf(events).filter(node => node.parent === parent);

export const named = (events: readonly SimEvent[], name: string): Started[] =>
  startedOf(events).filter(node => node.name === name);

export const only = <T,>(items: readonly T[]): T => {
  expect(items).toHaveLength(1);
  return items[0] as T;
};

export const stepsOf = (events: readonly SimEvent[], id: string): string[] =>
  events.flatMap(event => (event.kind === 'node.step' && event.id === id ? [event.text] : []));

const HasLanded = { held: false, written: true } as const;

/**
 * Lists the writes that landed.
 */
export const writesOf = (
  events: readonly SimEvent[],
): Extract<SimEvent, { kind: 'code.written' }>[] =>
  eventsOf(events, 'code.written').filter(({ stage }) => HasLanded[stage]);

const IsSession = { agent: false, session: true, skill: false } as const;

/**
 * Lists the sessions issues are worked in, which run under their developer's own.
 */
export const sessionsOf = (events: readonly SimEvent[]): Started[] =>
  startedOf(events).filter(({ node, parent }) => IsSession[node] && parent !== null);

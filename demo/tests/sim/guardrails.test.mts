import { beforeAll, describe, expect, it } from 'vitest';

import type { SimEvent } from '../../sim/events.mts';

import { loadPreset } from '../../mission-control/src/entry/presets.ts';
import { Nick, Teammate } from '../../sim/scenario.mts';
import { createWorld } from '../../sim/world.mts';

import { eventsOf, named } from './helpers.mts';

const Named = new Map<string, number | string>([
  ['expiry-window', 7],
  ['low-stock-boundary', 1],
  ['presenter', `@${Nick}`],
  ['reorder-case-size', 2],
  ['teammate', `@${Teammate}`],
]);

/**
 * Plays preset 1 to its end, each question answered yes.
 */
const played = (): SimEvent[] => {
  const world = createWorld({ mode: 'manual', scenario: 'conversation', seed: 7 });
  const prompts = loadPreset('1').developers.map(({ turns }) =>
    turns
      .map(({ prompt }) => prompt)
      .join(' ')
      .replaceAll(/\{\{([^}]+)\}\}/g, (_whole, key: string) => String(Named.get(key))),
  );
  const events: SimEvent[] = [];
  for (const [index, developer] of [Nick, Teammate].entries()) {
    world.say(developer, prompts.at(index) ?? '');
  }
  while (world.time < 6000) {
    events.push(...world.tick(1));
    for (const { id } of world.prompts()) {
      world.answer(id, 'once');
    }
  }
  return events;
};

describe('the guardrails around a simulated run', () => {
  let events: SimEvent[];

  beforeAll(() => {
    events = played();
  });

  it('formats and judges every write', () => {
    const files = (found: readonly { agentId: null | string; file?: string }[]): string[] =>
      found.map(({ agentId, file }) => `${String(agentId)} ${String(file)}`).sort();

    const written = files(
      eventsOf(events, 'code.written').filter(({ stage }) => stage === 'written'),
    );
    const judged = eventsOf(events, 'judge.run').filter(({ stage }) => stage === 'after-write');
    expect(files(judged.filter(({ state }) => state === 'started'))).toStrictEqual(written);
    expect(files(judged.filter(({ state }) => state !== 'started'))).toStrictEqual(written);
    expect(
      new Set(
        files(
          eventsOf(events, 'check.run').filter(
            run => [run.check, run.stage, run.state].join(' ') === 'format after-write passed',
          ),
        ),
      ),
    ).toStrictEqual(new Set(written));
  });

  it('lets what is owed climb, and drains it to nothing for each developer', () => {
    for (const developer of [Nick, Teammate]) {
      for (const what of ['doc-blocks', 'findings'] as const) {
        const counts = eventsOf(events, 'owed.changed')
          .filter(change => change.developer === developer && change.what === what)
          .map(({ now }) => now);
        expect(Math.max(...counts)).toBeGreaterThan(0);
        expect(counts.at(-1)).toBe(0);
      }
    }
  });

  it('passes an agent’s stop before its commit starts', () => {
    const stops = eventsOf(events, 'stop.run');
    const before = eventsOf(events, 'commit.run')
      .filter(({ state }) => state === 'started')
      .flatMap(
        commit =>
          stops.findLast(stop => stop.agentId === commit.agentId && stop.seq < commit.seq)?.state ??
          [],
      );
    expect(stops.filter(({ state }) => state === 'held').length).toBeGreaterThan(0);
    expect(new Set(before)).toStrictEqual(new Set(['passed']));
  });

  it('refuses the one commit that still owes a doc block, and commits it once it is paid', () => {
    const refused = eventsOf(events, 'commit.run').filter(({ state }) => state === 'refused');
    expect(refused).toHaveLength(1);
    const [{ id, text }] = refused as [(typeof refused)[0]];
    expect(text).toMatch(/^DOC DEBT: this commit carries 1 file\(s\)/);
    expect(
      eventsOf(events, 'commit.run')
        .filter(run => run.id === id)
        .at(-1)?.state,
    ).toBe('committed');
    const raised = eventsOf(events, 'finding.raised').filter(({ stage }) => stage === 'commit');
    const fixed = eventsOf(events, 'finding.fixed').filter(({ stage }) => stage === 'commit');
    expect(fixed.map(finding => finding.id)).toStrictEqual(raised.map(finding => finding.id));
  });

  it('pushes the commit it made', () => {
    const committed = eventsOf(events, 'commit.run').flatMap(({ sha }) => sha ?? []);
    const heads = new Set(
      eventsOf(events, 'node.step').flatMap(
        ({ text }) => /^(?:force-)?pushed ([0-9a-f]{7})/.exec(text)?.at(1) ?? [],
      ),
    );
    expect(committed.length).toBeGreaterThan(0);
    expect(committed.filter(sha => !heads.has(sha))).toStrictEqual([]);
  });

  it('has both developers’ judges at work at one time, beside a prose writer', () => {
    const working = new Map<string, string>();
    let together = 0;
    for (const event of events) {
      if (event.kind === 'judge.run') {
        if (event.state === 'started') {
          working.set(event.id, event.agentId);
        } else {
          working.delete(event.id);
        }
        together = Math.max(together, new Set(working.values()).size);
      }
    }
    expect(together).toBeGreaterThan(1);
    expect(named(events, 'prose-writer').length).toBeGreaterThan(0);
  });
});

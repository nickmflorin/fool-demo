import { beforeAll, describe, expect, it } from 'vitest';

import type { SimEvent } from '../../sim/events.mts';

import { recordRun } from '../../sim/record.mts';
import { Nick, Teammate } from '../../sim/scenario.mts';

import { eventsOf, named, writesOf } from './helpers.mts';
import { playPresetOne } from './preset-one.mts';

const IsAtStop = {
  'after-write': false,
  ci: false,
  commit: false,
  push: false,
  stop: true,
  'write-gate': false,
} as const;

describe('the guardrails around a simulated run', () => {
  let events: SimEvent[];

  beforeAll(() => {
    ({ events } = playPresetOne());
  });

  it('formats and judges every write of code, and no page', () => {
    const files = (found: readonly { agentId: null | string; file?: string }[]): string[] =>
      found.map(({ agentId, file }) => `${String(agentId)} ${String(file)}`).sort();

    const written = files(writesOf(events).filter(({ file }) => !file.endsWith('.md')));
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

  it('advises on every held write of code, with rules that do not hold it', () => {
    const held = eventsOf(events, 'gate.held').filter(({ file }) => !file.endsWith('.md'));
    const advised = eventsOf(events, 'gate.advised');
    expect(advised.map(({ file }) => file)).toStrictEqual(held.map(({ file }) => file));
    const holding = new Set(held.flatMap(({ rules }) => rules.map(({ id }) => id)));
    expect(advised.flatMap(({ rules }) => rules).filter(({ id }) => holding.has(id))).toStrictEqual(
      [],
    );
  });

  it('raises everything a stop is held on at the moment it is held', () => {
    const holds = new Map(
      eventsOf(events, 'stop.run')
        .filter(({ text }) => text !== undefined)
        .map(({ agentId, at }) => [agentId, at]),
    );
    const late = eventsOf(events, 'finding.raised').filter(
      ({ agentId, at, stage }) => IsAtStop[stage] && at > (holds.get(agentId ?? '') ?? at),
    );
    expect(holds.size).toBeGreaterThan(0);
    expect(late).toStrictEqual([]);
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

  it('lists each file of a commit once', () => {
    expect(
      eventsOf(events, 'commit.run').filter(({ files }) => new Set(files).size !== files.length),
    ).toStrictEqual([]);
  });

  it('refuses a commit for a doc block where the presenter alone works through agents', () => {
    const { events: single } = recordRun({ scenario: 'single', seed: 7 });
    expect(
      eventsOf(single, 'commit.run').filter(({ text = '' }) => text.startsWith('DOC DEBT')),
    ).toHaveLength(1);
  });

  it('refuses the commit of every problem found at one, in any run', () => {
    const { events: team } = recordRun({ scenario: 'team', seed: 7 });
    const refused = eventsOf(team, 'commit.run').filter(({ state }) => state === 'refused');
    const raised = eventsOf(team, 'finding.raised').filter(({ stage }) => stage === 'commit');
    expect(raised.length).toBeGreaterThan(0);
    expect(refused.map(({ agentId }) => agentId)).toStrictEqual(
      raised.map(({ agentId }) => agentId),
    );
  });

  it('shows a change of its own for each write to a file', () => {
    const shown = writesOf(events)
      .filter(({ file }) => file === 'packages/pantry/src/reorder.mts')
      .map(({ excerpt = [] }) => excerpt.join('\n'));
    expect(shown.length).toBeGreaterThan(2);
    expect(new Set(shown).size).toBe(shown.length);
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

import { describe, expect, it } from 'vitest';

import { recordRun, toJsonl } from '../../sim/record.mts';

import { eventsOf, startedOf } from './helpers.mts';

const mergedOf = (events: ReturnType<typeof recordRun>['events']): number[] =>
  [
    ...new Set(
      events.flatMap(event =>
        event.kind === 'pr.state' && event.merged ? [event.pullRequest] : [],
      ),
    ),
  ].sort((left, right) => left - right);

describe('recordRun', () => {
  it('is deterministic for a seed, and differs between seeds', () => {
    const first = toJsonl(recordRun({ scenario: 'single', seed: 7 }).events);
    const again = toJsonl(recordRun({ scenario: 'single', seed: 7 }).events);
    const other = toJsonl(recordRun({ scenario: 'single', seed: 8 }).events);
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  it('plays the single scenario to the end, in 50 to 100 world-minutes', () => {
    const recording = recordRun({ scenario: 'single', seed: 7 });
    expect(recording.finished).toBe(true);
    expect(recording.seconds).toBeGreaterThan(50 * 60);
    expect(recording.seconds).toBeLessThan(100 * 60);
    expect(recording.events.at(-1)?.kind).toBe('run.finished');
  });

  it('merges every pull request of the single scenario', () => {
    const recording = recordRun({ scenario: 'single', seed: 7 });
    expect(mergedOf(recording.events)).toStrictEqual([11, 12, 13, 14, 15, 16, 17, 18]);
  });

  it('plays the team scenario to the end with every pull request merged', () => {
    const recording = recordRun({ scenario: 'team', seed: 4 });
    expect(recording.finished).toBe(true);
    expect(mergedOf(recording.events)).toStrictEqual([
      11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25, 26,
    ]);
  });

  it('plays the team scenario with four developers', () => {
    const recording = recordRun({ scenario: 'team', seed: 4 });
    expect(new Set(startedOf(recording.events).map(node => node.developer))).toStrictEqual(
      new Set(['nickmflorin', 'nicksfriend-ai', 'maya', 'jonas']),
    );
  });

  it('labels every action it submits as the autopilot, with every standing order on', () => {
    const { events } = recordRun({ scenario: 'single', seed: 7 });
    const decisions = eventsOf(events, 'decision');
    expect(decisions.length).toBeGreaterThan(0);
    expect(new Set(decisions.map(event => event.by))).toStrictEqual(new Set(['autopilot']));
  });

  it('emits events in order', () => {
    const { events } = recordRun({ scenario: 'single', seed: 7 });
    for (const [index, event] of events.entries()) {
      expect(event.seq).toBe(index + 1);
      expect(Date.parse(event.at)).toBeGreaterThanOrEqual(
        Date.parse(events[Math.max(0, index - 1)]?.at ?? event.at),
      );
    }
  });

  it('ends every agent it starts', () => {
    const { events } = recordRun({ scenario: 'single', seed: 7 });
    const ended = new Set(eventsOf(events, 'node.ended').map(event => event.id));
    expect(
      startedOf(events)
        .filter(node => node.node === 'agent')
        .map(node => node.id)
        .filter(id => !ended.has(id)),
    ).toStrictEqual([]);
  });

  it('slips the rounding defect to CI', () => {
    const { events } = recordRun({ scenario: 'single', seed: 7 });
    expect(eventsOf(events, 'finding.raised')).toContainEqual(
      expect.objectContaining({ defect: 'rounding-off-by-one', stage: 'ci' }),
    );
  });

  it('posts a review that requests changes', () => {
    const { events } = recordRun({ scenario: 'single', seed: 7 });
    expect(
      eventsOf(events, 'review.posted').some(event => event.verdict === 'REQUEST_CHANGES'),
    ).toBe(true);
  });
});

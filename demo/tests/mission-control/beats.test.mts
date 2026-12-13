import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';
import type { Beat } from '../../mission-control/src/export/beats.ts';

import { createBeats } from '../../mission-control/src/export/beats.ts';
import { foldEntries } from '../../mission-control/src/state.ts';

const file = 'packages/pantry/src/pantry.mts';

type BodyOf<Kind extends RunEventBody['kind']> = Extract<RunEventBody, { kind: Kind }>;

const Session: RunEventBody = {
  depth: 1,
  developer: 'nick',
  id: 'nick/7',
  kind: 'node.started',
  label: 'feat/7-expiry',
  name: '#7 Expiry window',
  node: 'session',
  parent: null,
};

const started = (name: string, id: string, node: 'agent' | 'skill'): BodyOf<'node.started'> => ({
  depth: 2,
  developer: 'nick',
  id,
  kind: 'node.started',
  label: '#7',
  name,
  node,
  parent: 'nick/7',
});

const planShown = (revision: number): BodyOf<'chat.plan'> => ({
  developer: 'nick',
  id: 'plan-1',
  issue: 7,
  kind: 'chat.plan',
  lines: [],
  revision,
});

const commit = (state: 'committed' | 'refused'): BodyOf<'commit.run'> => ({
  agentId: 'nick/7',
  files: [file],
  findings: 1,
  id: 'commit-1',
  kind: 'commit.run',
  restaged: [],
  sha: null,
  state,
  text: 'check-runner (at-commit) refuses the commit on 1 finding(s).',
});

const Owed: RunEventBody = {
  agentId: 'nick/7',
  file,
  id: 'owed-1',
  kind: 'finding.raised',
  line: 4,
  message: 'a new declaration still owes its doc block',
  rule: 'code-quality/style/commenting/jsdoc/content',
  severity: 'error',
  stage: 'commit',
  tool: 'jsdoc',
};

const beatsOf = (...batches: RunEventBody[][]): Beat[] => {
  const read = createBeats();
  const all: RunEvent[] = [];
  return [[Session], ...batches].flatMap(batch => {
    const events = batch.map(
      (body, index): RunEvent => ({
        ...body,
        at: new Date(Date.UTC(2026, 11, 12, 10, 0, all.length + index)).toISOString(),
        seq: all.length + index,
        source: 'sessions',
      }),
    );
    all.push(...events);
    const entries = all.map((event, index) => ({ displayAt: index, event, logAt: index }));
    return read(events, foldEntries(entries, entries.length));
  });
};

describe('the beats of a film', () => {
  it('tells a plan shown, then each revision of it', () => {
    expect(beatsOf([planShown(0)], [planShown(1)]).map(({ kind }) => kind)).toStrictEqual([
      'plan-waiting',
      'plan-revised',
    ]);
  });

  it('tells the first agent that builds after a plan, and no later one', () => {
    const beats = beatsOf(
      [planShown(0)],
      [
        started('planned-code-writer', 'nick/a', 'agent'),
        started('test-writer', 'nick/b', 'agent'),
      ],
    );
    expect(beats.at(-1)).toStrictEqual({
      detail: 'nick: planned-code-writer on #7',
      kind: 'agents-start',
    });
    expect(beats).toHaveLength(2);
  });

  it('gives a refused commit its reason, then tells when it passes', () => {
    expect(beatsOf([commit('refused'), Owed], [commit('committed')])).toStrictEqual([
      {
        detail:
          'nick #7 Expiry window feat/7-expiry: ' +
          'pantry.mts:4 a new declaration still owes its doc block',
        kind: 'commit-refused',
      },
      {
        detail: 'nick #7 Expiry window feat/7-expiry: the refused commit passes',
        kind: 'commit-passed',
      },
    ]);
  });

  it('says nothing of a commit that was never refused', () => {
    expect(beatsOf([commit('committed')])).toStrictEqual([]);
  });

  it.each([
    { kind: 'review-started', skill: 'pr-self-reviewing' },
    { kind: 'review-started', skill: 'pr-reviewing' },
    { kind: 'rebase', skill: 'pr-rebasing' },
  ])('tells $skill as $kind', ({ kind, skill }) => {
    expect(beatsOf([started(skill, 'nick/s', 'skill')]).map(beat => beat.kind)).toStrictEqual([
      kind,
    ]);
  });
});

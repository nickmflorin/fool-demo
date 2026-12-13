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

const says = (text: string): RunEventBody => ({ developer: 'nick', kind: 'chat.message', text });

const asks = (text: string): RunEventBody => ({ developer: 'nick', kind: 'chat.prompt', text });

const TurnOver: RunEventBody = { developer: 'nick', kind: 'chat.turn', state: 'yours' };

const ciCheck = (state: 'failed' | 'passed' | 'started'): RunEventBody => ({
  agentId: null,
  check: 'ci',
  kind: 'check.run',
  pullRequest: 12,
  state,
});

const pull = (merged: boolean): RunEventBody => ({
  author: 'nick',
  base: 'main',
  behindBase: 0,
  checks: 'passing',
  children: [],
  conflict: '',
  head: 'feat/7-expiry',
  isDraft: false,
  isOwn: true,
  issue: 7,
  kind: 'pr.state',
  leftOpen: false,
  merged,
  pullRequest: 12,
  review: 'approved',
  title: 'Add an expiry window',
  unresolvedThreads: 0,
});

const kindsOf = (...batches: RunEventBody[][]): string[] =>
  beatsOf(...batches).map(({ kind }) => kind);

describe('the beats of a live run, which tells less than the engine', () => {
  it('reads a plan from the message it is given in, once, and the agents after it', () => {
    expect(
      kindsOf(
        [asks('read issue 7 and plan it')],
        [says('## Plan for #7: an expiry window\nFiles\n- expiry.mts'), TurnOver],
        [asks('also cover no date')],
        [says('## Plan for #7: an expiry window\nFiles\n- expiry.mts, with no date'), TurnOver],
        [asks('proceed')],
        [started('planned-code-writer', 'nick/a', 'agent')],
        [TurnOver],
      ),
    ).toStrictEqual(['plan-waiting', 'plan-revised', 'agents-start']);
  });

  it('takes a turn that ends on the plan asked for as the plan, in whatever words', () => {
    expect(
      kindsOf(
        [asks('open a draft PR with a plan for issue 7')],
        [says('The draft is open, with the plan in it.'), TurnOver],
        [asks('also cover no date')],
        [says('Done.'), TurnOver],
      ),
    ).toStrictEqual(['plan-waiting', 'plan-revised']);
  });

  it('finds no plan in a turn that asked for none, or that ends on written code', () => {
    expect(kindsOf([asks('fix CI')], [TurnOver])).toStrictEqual([]);
    expect(
      kindsOf(
        [asks('plan issue 7 and go ahead')],
        [
          {
            agentId: 'nick/7',
            file,
            kind: 'code.written',
            lines: 4,
            stage: 'written',
            tool: 'Edit',
          },
        ],
        [TurnOver],
      ),
    ).toStrictEqual([]);
  });

  it('knows the second try of a refused commit by its files', () => {
    expect(
      kindsOf([commit('refused')], [{ ...commit('committed'), id: 'commit-2' }]),
    ).toStrictEqual(['commit-refused', 'commit-passed']);
  });

  it('tells CI from the checks GitHub reports, each result once', () => {
    expect(
      kindsOf(
        [ciCheck('started')],
        [ciCheck('failed')],
        [ciCheck('failed')],
        [ciCheck('started')],
        [ciCheck('passed')],
      ),
    ).toStrictEqual(['ci-failed', 'ci-passed']);
  });

  it('tells no merge that was there before the run', () => {
    expect(kindsOf([pull(true)])).toStrictEqual([]);
    expect(kindsOf([pull(false)], [pull(true)])).toStrictEqual(['merge']);
  });

  it('names the pull request a skill was typed with, without its flags', () => {
    const skill = started('pr-self-reviewing', 'nick/s', 'skill');
    expect(
      beatsOf([{ ...skill, label: '11 --tests none --no-verify' }]).map(({ detail }) => detail),
    ).toStrictEqual(['nick self-reviews #11']);
  });

  it('finds a plan on a draft pull request in the report that closes its skill', () => {
    const report = (words: string): RunEventBody =>
      says(`Draft PR #108 ${words}.\nIt lists what expires in a window.\nSay what to change.`);

    const beats = beatsOf(
      [
        {
          agentCap: 24,
          developers: [{ login: 'nick', name: 'Nick' }],
          kind: 'run.started',
          label: 'LIVE RUN',
          product: 'larder',
          runDate: '2026-12-12',
          scenario: 'live',
          session: 'live',
          teammate: 'peer',
          you: 'nick',
        },
      ],
      [asks('open a draft PR with a plan for issue 103')],
      [started('docs-writing-plan', 'nick/p', 'skill')],
      [report('holds the plan for issue 103'), TurnOver],
      [asks('also say what happens with no date')],
      [started('docs-revising-plan', 'nick/r', 'skill')],
      [report('now covers no date'), TurnOver],
    );
    expect(beats).toStrictEqual([
      { detail: 'Nick: the plan for #103, on draft #108', kind: 'plan-waiting' },
      { detail: 'Nick: the plan for #103, on draft #108', kind: 'plan-revised' },
    ]);
  });
});

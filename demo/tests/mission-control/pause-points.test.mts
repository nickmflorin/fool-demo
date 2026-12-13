import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';

import { withPausePoints } from '../../mission-control/src/export/pause-points.ts';
import { createWorld } from '../../sim/index.mts';
import { runUntil } from '../sim/helpers.mts';

const logOf = (...bodies: RunEventBody[]): RunEvent[] =>
  bodies.map((body, index) => ({
    ...body,
    at: new Date(Date.UTC(2026, 11, 12, 10, index)).toISOString(),
    seq: index,
    source: 'github',
  }));

const pausesOf = (events: readonly RunEvent[]): { pr: null | number; reason: string }[] =>
  events.flatMap(event =>
    event.kind === 'run.paused' ? [{ pr: event.pr, reason: event.reason }] : [],
  );

type BodyOf<K extends RunEventBody['kind']> = Extract<RunEventBody, { kind: K }>;

const pull = (
  pullRequest: number,
  changed: Partial<BodyOf<'pr.state'>> = {},
): BodyOf<'pr.state'> => ({
  author: 'nick',
  base: 'main',
  behindBase: 0,
  checks: 'pending',
  children: [],
  conflict: '',
  head: 'feat/spec',
  isDraft: false,
  isOwn: true,
  issue: null,
  kind: 'pr.state',
  leftOpen: false,
  merged: false,
  pullRequest,
  review: 'none',
  title: 'A change',
  unresolvedThreads: 0,
  ...changed,
});

const ready = (pullRequest: number): BodyOf<'pr.state'> =>
  pull(pullRequest, { checks: 'passing', review: 'approved' });

const review = (pullRequest: number, reviewer: string): BodyOf<'review.posted'> => ({
  findings: [],
  kind: 'review.posted',
  pullRequest,
  reviewer,
  verdict: 'COMMENT',
});

const failedRun = (pullRequest: number): BodyOf<'ci.run'> => ({
  attempt: 1,
  jobs: [],
  kind: 'ci.run',
  pullRequest,
  runId: `run-${pullRequest}`,
  sha: 'abc1234',
  state: 'failed',
  workspaces: [],
});

describe('the pauses of a recording that marks none', () => {
  it('come after the first self-review, the first CI failure and the first merge after it', () => {
    const log = logOf(
      pull(11),
      pull(12),
      review(11, 'teammate'),
      review(12, 'nick'),
      ready(11),
      failedRun(12),
      pull(12, { checks: 'passing', isDraft: true, review: 'approved' }),
      ready(12),
      ready(11),
    );
    expect(pausesOf(withPausePoints(log))).toStrictEqual([
      { pr: 12, reason: 'review posted on #12' },
      { pr: 12, reason: 'CI failed on #12' },
      { pr: 12, reason: '#12 is approved and green: merge it' },
    ]);
  });

  it('come at any review and any merge where no author reviewed and CI never failed', () => {
    expect(
      pausesOf(withPausePoints(logOf(pull(11), review(11, 'teammate'), ready(11)))),
    ).toStrictEqual([
      { pr: 11, reason: 'review posted on #11' },
      { pr: 11, reason: '#11 is approved and green: merge it' },
    ]);
  });

  it('come at a CI failure that only the checks on GitHub tell of', () => {
    const log = logOf(pull(11), {
      agentId: null,
      check: 'ci',
      kind: 'check.run',
      pullRequest: 11,
      state: 'failed',
    });
    expect(pausesOf(withPausePoints(log))).toStrictEqual([{ pr: 11, reason: 'CI failed on #11' }]);
  });

  it('are none where nothing a film holds on happened', () => {
    const log = logOf(pull(11));
    expect(withPausePoints(log)).toStrictEqual(log);
  });

  it.each(['single', 'team'] as const)(
    "match the engine's own review and CI failure pauses in a %s run",
    scenario => {
      const world = createWorld({ mode: 'autonomous', profile: 'dev', scenario, seed: 7 });
      const log = runUntil(world, () => world.finished, 12_000) as RunEvent[];
      const unmarked = log.filter(({ kind }) => kind !== 'run.paused');
      expect(pausesOf(log)).toHaveLength(2);
      expect(pausesOf(withPausePoints(unmarked)).slice(0, 2)).toStrictEqual(pausesOf(log));
    },
  );
});

describe('a recording that marks its own pauses', () => {
  it('keeps them, and gains none', () => {
    const log = logOf(
      pull(11),
      review(11, 'nick'),
      { kind: 'run.paused', pr: 11, reason: 'a moment of its own' },
      ready(11),
    );
    expect(withPausePoints(log)).toBe(log);
  });
});

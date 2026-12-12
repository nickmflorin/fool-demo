import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { OpenPullRequest, Override, RunRecord, StepResult } from '../../ci/types.mts';

import { parseArguments } from '../../ci/command/main.mts';
import { PaceSchedule, parsePace } from '../../ci/pace.mts';
import { applyOverride, overrideForStep, statusBodyOf } from '../../ci/runner.mts';
import { CiStateFile } from '../../ci/state.mts';
import { decideRuns, nextAttempt } from '../../ci/watch.mts';

const pullRequest = (
  number: number,
  headSha: string,
  extra: Partial<OpenPullRequest> = {},
): OpenPullRequest => ({
  author: 'presenter',
  baseRef: 'main',
  headRef: `feat/${number}`,
  headSha,
  isCrossRepository: false,
  isDraft: false,
  number,
  ...extra,
});

const record = (number: number, headSha: string, attempt = 1): RunRecord => ({
  attempt,
  description: 'd',
  endedAt: null,
  headSha,
  pullRequest: number,
  startedAt: '2026-12-11T00:00:00.000Z',
  state: 'success',
});

const Workflow = { baseBranches: ['main'] };

describe('decideRuns', () => {
  it('starts a run for each new head of a judged pull request, once', () => {
    const decision = decideRuns({
      open: [
        pullRequest(1, 'a'),
        pullRequest(2, 'b'),
        pullRequest(3, 'c', { isDraft: true }),
        pullRequest(4, 'd', { baseRef: 'feat/1' }),
      ],
      recorded: { '2': record(2, 'b') },
      running: new Map(),
      workflow: Workflow,
    });
    expect(decision.start.map(({ number }) => number)).toStrictEqual([1]);
    expect(decision.cancel).toStrictEqual([]);
  });

  it('cancels the run of a superseded head and starts the new one', () => {
    const decision = decideRuns({
      open: [pullRequest(1, 'new')],
      recorded: {},
      running: new Map([[1, 'old']]),
      workflow: Workflow,
    });
    expect(decision.cancel).toStrictEqual([1]);
    expect(decision.start.map(({ headSha }) => headSha)).toStrictEqual(['new']);
  });

  it('runs a head again whose last run was cancelled', () => {
    const decision = decideRuns({
      open: [pullRequest(1, 'a')],
      recorded: { '1': { ...record(1, 'a'), state: 'error' } },
      running: new Map(),
      workflow: Workflow,
    });
    expect(decision.start.map(({ number }) => number)).toStrictEqual([1]);
  });

  it('leaves a run in flight alone and cancels the run of a closed pull request', () => {
    const decision = decideRuns({
      open: [pullRequest(1, 'a')],
      recorded: {},
      running: new Map([
        [1, 'a'],
        [9, 'z'],
      ]),
      workflow: Workflow,
    });
    expect(decision.start).toStrictEqual([]);
    expect(decision.cancel).toStrictEqual([9]);
  });
});

describe('nextAttempt', () => {
  it('counts reruns of the same head and restarts on a new one', () => {
    expect(nextAttempt(null, 'a')).toBe(1);
    expect(nextAttempt(record(1, 'a', 2), 'a')).toBe(3);
    expect(nextAttempt(record(1, 'a', 2), 'b')).toBe(1);
  });
});

describe('overrides', () => {
  const failing: StepResult = {
    failures: [
      { expected: null, file: 'a.test.mts', kind: 'test', message: 'm', name: 'n', received: null },
    ],
    output: ['FAIL'],
    passed: false,
  };
  const passing: StepResult = { failures: [], output: ['ok'], passed: true };
  const fail: Override = {
    outcome: 'fail',
    reason: 'Flaky network in the payments spec',
    setAt: 'now',
  };
  const pass: Override = { outcome: 'pass', reason: null, setAt: 'now' };

  it('turns every step green on a forced pass', () => {
    expect(applyOverride([failing, passing], pass).every(({ passed }) => passed)).toBe(true);
  });

  it('fails only the last step of the root job on a forced fail, with the reason', () => {
    expect(overrideForStep(fail, { isLastStep: false, isRootJob: true })).toBeNull();
    expect(overrideForStep(fail, { isLastStep: true, isRootJob: false })).toBeNull();
    const [result] = applyOverride(
      [passing],
      overrideForStep(fail, { isLastStep: true, isRootJob: true }),
    );
    expect(result).toMatchObject({
      output: ['ok', 'Flaky network in the payments spec'],
      passed: false,
    });
  });

  it('applies a forced pass to every step', () => {
    expect(overrideForStep(pass, { isLastStep: false, isRootJob: false })).toBe(pass);
  });

  it('is consumed by the run that takes it', () => {
    const state = CiStateFile.at(join(mkdtempSync(join(tmpdir(), 'ci-state-')), 'state.json'));
    state.setOverride(16, 'fail', 'boom', new Date('2026-12-11T00:00:00Z'));
    expect(state.takeOverride(16)).toMatchObject({ outcome: 'fail', reason: 'boom' });
    expect(state.takeOverride(16)).toBeNull();
  });
});

describe('statusBodyOf', () => {
  it('names the checked workspaces when everything passed', () => {
    expect(statusBodyOf([], ['@larder/pantry', 'api'])).toBe(
      'All checks passed for @larder/pantry, api',
    );
    expect(statusBodyOf([], [])).toBe('All checks passed; no product workspace changed');
  });
});

describe('pacing', () => {
  it('parses a pace in seconds or instant', () => {
    expect(parsePace('20')).toBe(20);
    expect(parsePace('20s')).toBe(20);
    expect(parsePace('instant')).toBe('instant');
    expect(parsePace('-1')).toBeNull();
  });

  it('spreads a paced run by weight, and holds only what the real step did not use', () => {
    const schedule = PaceSchedule.of(10, ['Check out the repository', 'Tests'], 1000);
    expect(schedule.endOf(0)).toBe(1000 + 2500);
    expect(schedule.endOf(1)).toBe(1000 + 10_000);
    expect(schedule.holdFor(0, 2000)).toBe(1500);
    expect(schedule.holdFor(0, 9000)).toBe(0);
  });

  it('holds nothing at the instant pace', () => {
    const schedule = PaceSchedule.of('instant', ['Tests'], 1000);
    expect(schedule.holdFor(0, 1000)).toBe(0);
  });
});

describe('parseArguments', () => {
  it('reads a forced failure with its reason', () => {
    expect(parseArguments(['fail', '16', '--reason', 'Flaky spec', '--json'])).toMatchObject({
      command: 'fail',
      json: true,
      positional: ['16'],
      reason: 'Flaky spec',
    });
  });

  it('refuses an interval that would hammer the API', () => {
    expect(parseArguments(['watch', '--interval', '0.5'])).toBeTypeOf('string');
  });
});

import type { CiFailure, CiJobPlan, CiRunKey } from '../../mission-control/src/events.ts';
import type { Process } from '../scheduler.mts';
import type { CiRun, PrState, Sim } from '../state.mts';

import { wait } from '../scheduler.mts';

const Steps: readonly { name: string; output: string; share: number }[] = [
  { name: 'Check out the repository', output: 'HEAD is now at the pushed commit', share: 0.6 },
  { name: 'Set up Node and Yarn, and install', output: 'Done in 21s', share: 1.4 },
  { name: 'Prettier', output: 'All matched files use Prettier code style!', share: 0.6 },
  { name: 'ESLint', output: '0 problems', share: 1.1 },
  { name: 'CSpell', output: 'CSpell: Files checked: 214, Issues found: 0', share: 0.5 },
  { name: 'Typecheck', output: 'tsc: no errors in 19 workspaces', share: 1.2 },
  { name: 'Tests', output: 'Test Files  86 passed (86)', share: 1.6 },
];

export const CiJobs: CiJobPlan[] = [
  { id: 'checks', name: 'checks', needs: [], steps: Steps.map(({ name }) => name) },
  {
    id: 'ci-success',
    name: 'ci-success',
    needs: ['checks'],
    steps: ['Require every needed job to have passed'],
  },
];

const failuresOf = (pr: PrState): CiFailure[] =>
  pr.planted.map(planted => ({
    expected: planted.expected,
    file: planted.spec,
    kind: 'test',
    message: `${planted.message}: expected ${planted.expected}, received ${planted.received}`,
    name: planted.name,
    received: planted.received,
  }));

/**
 * Starts a CI run on the pull request's head, cancelling the run a newer push supersedes.
 */
export const startCi = (sim: Sim, pr: PrState): void => {
  if (pr.ci !== null && !pr.ci.done) {
    pr.ci.cancelled = true;
  }
  const attempt = pr.ci !== null && pr.ci.sha === pr.head ? pr.ci.attempt + 1 : 1;
  const run: CiRun = {
    attempt,
    cancelled: false,
    done: false,
    runId: `${String(pr.number)}-${pr.head}-${String(attempt)}`,
    sha: pr.head,
  };
  pr.ci = run;
  pr.checks = 'pending';
  sim.spawn(ciRun(sim, pr, run));
};

function* ciRun(sim: Sim, pr: PrState, run: CiRun): Process {
  const key: CiRunKey = {
    attempt: run.attempt,
    pullRequest: pr.number,
    runId: run.runId,
    sha: run.sha,
  };
  sim.emit('github', { ...key, jobs: CiJobs, kind: 'ci.run', state: 'started', workspaces: [] });
  for (const job of CiJobs) {
    sim.emit('github', {
      ...key,
      durationMs: null,
      job: job.id,
      kind: 'ci.job',
      needs: job.needs,
      state: 'queued',
    });
  }
  sim.emit('github', {
    agentId: null,
    check: 'ci',
    kind: 'check.run',
    pullRequest: pr.number,
    stage: 'ci',
    state: 'started',
  });
  sim.prStage(pr, 'ci', 'active', 'CI is running', 'agent');
  yield wait(sim.rng.around(sim.pace.ciStep * 0.5));

  const cancelled = (): boolean => run.cancelled;

  const finish = (): void => {
    run.done = true;
  };

  const cancel = (): void => {
    for (const job of CiJobs) {
      sim.emit('github', {
        ...key,
        durationMs: null,
        job: job.id,
        kind: 'ci.job',
        needs: job.needs,
        state: 'cancelled',
      });
    }
    sim.emit('github', { ...key, jobs: [], kind: 'ci.run', state: 'cancelled', workspaces: [] });
    run.done = true;
  };

  if (cancelled()) {
    cancel();
    return;
  }
  const jobStart = sim.now;
  sim.emit('github', {
    ...key,
    durationMs: null,
    job: 'checks',
    kind: 'ci.job',
    needs: [],
    state: 'started',
  });
  const failures = failuresOf(pr);
  for (const [index, step] of Steps.entries()) {
    sim.emit('github', {
      ...key,

      durationMs: null,
      failures: [],
      index,
      job: 'checks',
      kind: 'ci.step',
      output: [],
      state: 'started',
      step: step.name,
    });
    const seconds = sim.rng.around(sim.pace.ciStep * step.share);
    yield wait(seconds);
    if (cancelled()) {
      cancel();
      return;
    }
    const failed = step.name === 'Tests' && failures.length > 0;
    sim.emit('github', {
      ...key,

      durationMs: Math.round(seconds * 1000),
      failures: failed ? failures : [],
      index,
      job: 'checks',
      kind: 'ci.step',
      output: failed
        ? failures.map(failure => ('name' in failure ? `FAIL ${failure.name}` : 'FAIL'))
        : [step.output],
      state: failed ? 'failed' : 'passed',
      step: step.name,
    });
  }
  const passed = failures.length === 0;
  sim.emit('github', {
    ...key,

    durationMs: Math.round((sim.now - jobStart) * 1000),
    job: 'checks',
    kind: 'ci.job',
    needs: [],
    state: passed ? 'passed' : 'failed',
  });
  sim.emit('github', {
    ...key,
    durationMs: null,
    job: 'ci-success',
    kind: 'ci.job',
    needs: ['checks'],
    state: 'started',
  });
  yield wait(sim.rng.around(sim.pace.ciStep * 0.3));
  if (cancelled()) {
    cancel();
    return;
  }
  sim.emit('github', {
    ...key,

    durationMs: 400,
    failures: passed ? [] : [{ kind: 'error', message: 'checks failed' }],
    index: 0,
    job: 'ci-success',
    kind: 'ci.step',
    output: [passed ? 'every needed job passed' : 'checks: failure'],
    state: passed ? 'passed' : 'failed',
    step: 'Require every needed job to have passed',
  });
  sim.emit('github', {
    ...key,
    durationMs: 400,
    job: 'ci-success',
    kind: 'ci.job',
    needs: ['checks'],
    state: passed ? 'passed' : 'failed',
  });
  sim.emit('github', {
    ...key,

    jobs: [],
    kind: 'ci.run',
    state: passed ? 'passed' : 'failed',
    workspaces: ['@larder/units', '@larder/pantry', 'api'],
  });
  const detail = passed
    ? 'All checks passed'
    : `${String(failures.length)} failing test in ${
        pr.planted[0]?.spec.split('/').pop() ?? 'a spec'
      }`;
  sim.emit('github', {
    agentId: null,
    check: 'ci',
    detail,
    kind: 'check.run',
    pullRequest: pr.number,
    stage: 'ci',
    state: passed ? 'passed' : 'failed',
  });
  for (const planted of passed
    ? []
    : pr.planted.filter(entry => sim.once(`ci-${String(pr.number)}-${entry.defect}`))) {
    sim.emit('github', {
      agentId: null,
      defect: planted.defect,
      file: planted.file,
      id: `ci-${String(pr.number)}-${planted.defect}`,
      injected: true,
      kind: 'finding.raised',
      line: planted.line,
      message: `${planted.message}: expected ${planted.expected}, received ${planted.received}`,
      rule: planted.rule,
      severity: 'error',
      stage: 'ci',
      tool: 'tests',
    });
  }
  finish();
  pr.checks = passed ? 'passing' : 'failing';
  sim.prStage(
    pr,
    'ci',
    passed ? 'done' : 'failed',
    passed ? 'CI passed' : `CI failed: ${detail}`,
    'agent',
  );
  if (!passed) {
    sim.caption(
      `CI caught what no local check could on #${String(pr.number)}: ${
        pr.planted[0]?.message ?? ''
      }`,
      'bad',
    );
  }
  sim.emitPr(pr);
  if (!passed && pr.planted.length > 0) {
    sim.reach(
      'plantedCiFailure',
      `CI failed on #${String(pr.number)}: ${pr.planted.map(entry => entry.name).join(', ')}`,
      pr.number,
    );
  }
}

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import type { FanOutPolicy } from '@tooling/monorepo/config/checks';
import type { CheckRun, MechanicalLoopSteps, PendingCheck } from '@tooling/monorepo/model';
import { CheckRunState, MechanicalLoop } from '@tooling/monorepo/model';

import type { CheckAtBase, Session } from './types.mts';

import { createBufferedOutput } from './buffered-output.mts';
import { runChecks } from './execute.mts';
import { fixCheck } from './fix.mts';
import { nextPendingOf, readRecord, stateOf } from './records.mts';
import { tierRefusalsOf } from './rounds.mts';
import { printStatus } from './status.mts';
import { CheckState } from './types.mts';

const failedRunOf = (check: PendingCheck, root: string): CheckRun => {
  const record = readRecord({ id: check.id, root });
  return {
    check,
    coverageGaps: record?.coverageGaps,
    failedSpecs: record?.failedSpecs,
    log: record?.log,
    logText: record?.log === undefined ? undefined : readFileSync(join(root, record.log), 'utf8'),
    state: CheckRunState.Failed,
  };
};

const checkRunOf = (
  check: PendingCheck,
  planned: CheckAtBase | undefined,
  session: Session,
): CheckRun => {
  if (planned === undefined) {
    return { check, state: CheckRunState.Clear };
  }
  switch (stateOf(session, planned)) {
    case CheckState.Fail:
      return failedRunOf(check, session.root);
    case CheckState.LeftToCi:
    case CheckState.Never:
    case CheckState.Pass:
    case CheckState.Stale:
    case CheckState.Unavailable:
    case CheckState.Waived:
      return { check, state: CheckRunState.Clear };
  }
};

const mechanicalStepsOf = (session: Session): MechanicalLoopSteps => ({
  fix: async id => (await fixCheck(id, session, { output: createBufferedOutput() })) === 0,
  pending: () => nextPendingOf(session, session.planned.current().plan.checks),
  refusalsFor: ids => tierRefusalsOf(new Set(ids), session.planned.current(), session.root),
  run: async checks => {
    await runChecks(
      checks.map(check => check.id),
      session,
      { output: createBufferedOutput() },
    );
    const planned = new Map(
      session.planned.current().plan.allChecks.map(check => [check.id, check]),
    );
    return checks.map(check => checkRunOf(check, planned.get(check.id), session));
  },
});

/**
 * Runs the mechanical loop over the session's plan, then prints the plan's status and where the
 * loop stopped, and settles with the status's exit code.
 */
export const runMechanicalLoop = async (
  session: Session,
  fanOutPolicy: FanOutPolicy,
): Promise<number> => {
  const { plan } = session.planned.current();
  const outcome = await MechanicalLoop.of({
    breadth: { all: session.options.all ?? false, included: plan.included },
    changedPaths: plan.changed.map(entry => entry.path),
    fanOutPolicy,
    repository: session.repository,
    steps: mechanicalStepsOf(session),
  }).run();
  const exitCode = printStatus(session.planned.current(), session);
  stdout.write(outcome.lines.join('\n'));
  return exitCode;
};

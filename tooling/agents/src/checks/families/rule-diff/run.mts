import { join } from 'node:path';

import { DateTime } from 'luxon';
import { Checkout } from '@tooling/github/checkouts';
import { RuleDiffHandsOff, RuleDiffTimeoutMs } from '@tooling/monorepo/config/checks';
import { Repository } from '@tooling/monorepo/model';

import type { CheckOutcome, CheckRun } from '../outcome.mts';

import { EmptyOutcome } from '../outcome.mts';

import { isInsideRuleDiffPass, RuleDiffJudge } from './judge.mts';
import { launchRuleDiffWorker, reportStartFailure } from './worker-launch.mts';

/**
 * Defines the environment and the process-group ownership a rule-diff run takes in place of its
 * defaults.
 */
export interface RuleDiffOptions {
  readonly env?: NodeJS.ProcessEnv;
  /**
   * Whether the process leads its own process group, so that a later run may kill the group. A
   * synchronous Stop or commit run does not: its hook's pid leads no group, and killing that group
   * would kill the hook.
   *
   * @default false
   */
  readonly ownsGroup?: boolean;
}

interface HandOffToWorkersOptions {
  readonly env: NodeJS.ProcessEnv;
  readonly root: string;
}

const handOffToWorkers = (
  paths: readonly string[],
  { env, root }: HandOffToWorkersOptions,
): string[] => {
  try {
    const pathsByFile = new Map(paths.map(path => [join(root, path), path]));
    return Repository.at(root)
      .ruleDiffBackground({ clock: () => Date.now(), launcher: launchRuleDiffWorker })
      .handOff({ env, files: [...pathsByFile.keys()] })
      .flatMap(file => pathsByFile.get(file) ?? []);
  } catch (error) {
    reportStartFailure(error);
    return [];
  }
};

/**
 * Runs the rule-diff pass over a check run's files through the model layer, handing the unsettled
 * files to background workers at the triggers {@link RuleDiffHandsOff} names, and reports its
 * findings, guidance and notes as the checker's outcome.
 *
 * Nothing is judged inside a process that a rule-diff pass started.
 */
export const runRuleDiff = async (
  { blobsBeforeRewrite, files, root, trigger }: CheckRun,
  { env = process.env, ownsGroup = false }: RuleDiffOptions = {},
): Promise<CheckOutcome> => {
  if (isInsideRuleDiffPass(env)) {
    return { ...EmptyOutcome, passed: files };
  }
  return {
    ...EmptyOutcome,
    ...(await Repository.at(root)
      .ruleDiffPass({
        checkout: Checkout.at(root),
        clock: () => performance.now(),
        epochClock: () => DateTime.now().toMillis(),
        ...(RuleDiffHandsOff[trigger]
          ? { handOff: paths => handOffToWorkers(paths, { env, root }) }
          : {}),
        judge: RuleDiffJudge.of({ env, timeoutMs: RuleDiffTimeoutMs }),
        now: () => DateTime.now().toUTC().toISO(),
        ownsGroup,
        pid: process.pid,
      })
      .run({ blobsBeforeRewrite: blobsBeforeRewrite ?? new Map(), files, trigger })),
  };
};

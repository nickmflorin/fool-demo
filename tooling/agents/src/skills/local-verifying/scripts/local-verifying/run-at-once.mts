import { inspect } from 'node:util';

import { mapConcurrently } from '@tooling/lib/concurrency';

import type { CheckOutput } from './buffered-output.mts';
import type { PlanSession } from './plan-session.mts';

import { createBufferedOutput } from './buffered-output.mts';

/**
 * Defines how one check of a run is found in the process's plan, readied and run.
 */
export interface CheckSteps<P, C> {
  /**
   * The check a plan names under an id, or undefined where it names none.
   */
  readonly find: (planned: P, id: string) => C | undefined;
  readonly planned: PlanSession<P>;
  /**
   * The refusals and prerequisite builds that come before a check runs, settling to the exit code
   * that stops it, or to null where it goes on.
   */
  readonly prepare: (check: C, planned: P, output: CheckOutput) => Promise<null | number>;
  /**
   * The run of a check against the plan made after its prerequisites built.
   */
  readonly run: (check: C, planned: P, output: CheckOutput) => Promise<number>;
}

/**
 * Defines how many checks {@link runAtOnce} keeps running at once.
 */
export interface RunAtOnceOptions {
  readonly limit: number;
}

const runOne = async <P, C>(
  id: string,
  steps: CheckSteps<P, C>,
  output: CheckOutput,
): Promise<number> => {
  const planned = steps.planned.current();
  const check = steps.find(planned, id);
  if (check === undefined) {
    output.error(`no ${id} in the plan for this state; pass the flags status was given`);
    return 2;
  }
  const stopped = await steps.prepare(check, planned, output);
  if (stopped !== null) {
    return stopped;
  }
  const replanned = steps.planned.current();
  const current = steps.find(replanned, id);
  if (current === undefined) {
    output.error(`no ${id} in the plan made after its prerequisites built`);
    return 2;
  }
  return steps.run(current, replanned, output);
};

const runReported = async <P, C>(
  id: string,
  steps: CheckSteps<P, C>,
  output: CheckOutput,
): Promise<number> => {
  try {
    return await runOne(id, steps, output);
  } catch (error) {
    output.error(`${id} stopped on an error before it finished:`);
    output.write(inspect(error));
    return 1;
  }
};

/**
 * Runs the named checks, at most `limit` of them at a time, each reporting as one block when it
 * finishes, and answers the first failure's exit code once every check has ended.
 *
 * The checks share the process's plan and its library builds, so a library two of them read is
 * built once, where separate processes would each wait on the other's lock. Every check runs to its
 * end whatever another one does, so one run reports every failure the tier holds.
 *
 * The checks are capped rather than all started together because the fastest count depends on the
 * machine: measured, starting every check at once ran slower than running them in sequence on a
 * smaller machine.
 *
 * @template P The plan one process holds, with the library builds started against it.
 * @template C A check as the plan describes it.
 *
 * @param {readonly string[]} ids The ids of the checks to run, a repeated one running once.
 * @param {CheckSteps<P, C>} steps How each check is found, readied and run.
 * @param {CheckOutput} target The output every check's report is printed to.
 * @param {RunAtOnceOptions} options The bound on the run.
 * @param {number} options.limit The most checks that run at once.
 *
 * @returns {Promise<number>} The exit code of the first failing check, or zero.
 */
export const runAtOnce = async <P, C>(
  ids: readonly string[],
  steps: CheckSteps<P, C>,
  target: CheckOutput,
  { limit }: RunAtOnceOptions,
): Promise<number> => {
  const unique = [...new Set(ids)];
  const isAlone = unique.length === 1;
  const exitCodes = await mapConcurrently(
    unique,
    async id => {
      if (isAlone) {
        return runReported(id, steps, target);
      }
      const output = createBufferedOutput();
      try {
        return await runReported(id, steps, output);
      } finally {
        output.flush(target);
      }
    },
    { limit },
  );
  return exitCodes.find(exitCode => exitCode !== 0) ?? 0;
};

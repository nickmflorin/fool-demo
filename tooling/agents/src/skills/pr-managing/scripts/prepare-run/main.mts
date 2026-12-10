import { resolve } from 'node:path';

import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { Result } from '@tooling/lib/errors';
import type { ReviewPreparationError, ReviewRunMember } from '@tooling/monorepo/model';
import { ReviewPreparation, ReviewRunPreparation } from '@tooling/monorepo/model';

import type { PrepareRunEnvironment } from './types.mts';

import { parsePrepareRunArguments } from './arguments.mts';
import { CommandName, ExitStatus, UsageReporter } from './constants.mts';

const failed = (message: string): ExitStatus => {
  stdout.error(`${CommandName}: ${message}`);
  return ExitStatus.Failed;
};

/**
 * Runs the `prepare-run` command: prepares each pull request's review, prepares them together as
 * one run, writes the run's files, records its review procedure events and prints its summary,
 * resolving to the status the process exits with.
 *
 * Where the run's preparation fails, the events each pull request's own preparation found are
 * still recorded. A refused write of a corpus plan also fails the run, with the events the run's
 * preparation found recorded and no summary printed.
 */
export const main = async (
  argv: readonly string[],
  { callerDirectory, config, recordEvent, ...environment }: PrepareRunEnvironment,
): Promise<ExitStatus | ReturnType<typeof exitStatusOf>> => {
  const { data, error } = parsePrepareRunArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, UsageReporter);
  }
  const members = data.numbers.reduce<Result<readonly ReviewRunMember[], ReviewPreparationError>>(
    (outcome, number) => {
      if (outcome.error !== undefined) {
        return outcome;
      }
      const preparation = ReviewPreparation.read({ ...environment, mode: data.mode, number });
      return preparation.error === undefined
        ? { data: [...outcome.data, { number, preparation: preparation.data }] }
        : preparation;
    },
    { data: [] },
  );
  if (members.error !== undefined) {
    return failed(members.error.message);
  }
  const prepared = await ReviewRunPreparation.read({
    choices: data.choices,
    config,
    directory: resolve(callerDirectory, data.out),
    fallBack: data.fallBack,
    git: environment.git,
    members: members.data,
    selection: data.selection,
  });
  if (prepared.error !== undefined) {
    for (const event of members.data.flatMap(({ preparation }) => preparation.events)) {
      recordEvent(event);
    }
    return failed(prepared.error.message);
  }
  const written = prepared.data.writeTo();
  for (const event of prepared.data.events) {
    recordEvent(event);
  }
  if (written.error !== undefined) {
    return failed(written.error.message);
  }
  stdout.write(prepared.data.summary, { trailingNewline: false });
  return ExitStatus.Succeeded;
};

import { resolve } from 'node:path';

import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { ReviewCorpusPreparation, ReviewPreparation } from '@tooling/monorepo/model';

import type { PrepareReviewEnvironment } from './types.mts';

import { parsePrepareReviewArguments } from './arguments.mts';
import { CommandName, ExitStatus, UsageReporter } from './constants.mts';

const failed = (message: string): ExitStatus => {
  stdout.error(`${CommandName}: ${message}`);
  return ExitStatus.Failed;
};

/**
 * Prepares the review of the pull request the command line names, writes its files and corpora
 * under `--out`, records its review procedure events, prints its summary and returns the exit
 * status.
 *
 * A preparation that stops still succeeds. The run fails where the preparation returns a
 * {@link ReviewPreparationError}, and a usage error takes the status {@link exitStatusOf} gives it.
 * Where the corpus preparation fails, the events the pull request's own preparation found are still
 * recorded. A refused write of a corpus plan also fails the run, with the events the corpus
 * preparation found recorded and no summary printed.
 */
export const main = async (
  argv: readonly string[],
  { callerDirectory, config, recordEvent, ...environment }: PrepareReviewEnvironment,
): Promise<ExitStatus | ReturnType<typeof exitStatusOf>> => {
  const { data, error } = parsePrepareReviewArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, UsageReporter);
  }
  const preparation = ReviewPreparation.read({
    ...environment,
    mode: data.mode,
    number: data.number,
  });
  if (preparation.error !== undefined) {
    return failed(preparation.error.message);
  }
  const directory = resolve(callerDirectory, data.out);
  const prepared = await ReviewCorpusPreparation.read({
    choices: data.choices,
    config,
    directory,
    fallBack: data.fallBack,
    git: environment.git,
    preparation: preparation.data,
    selection: data.selection,
  });
  if (prepared.error !== undefined) {
    for (const event of preparation.data.events) {
      recordEvent(event);
    }
    return failed(prepared.error.message);
  }
  const written = prepared.data.writeTo(directory);
  for (const event of prepared.data.events) {
    recordEvent(event);
  }
  if (written.error !== undefined) {
    return failed(written.error.message);
  }
  stdout.write(prepared.data.summary, { trailingNewline: false });
  return ExitStatus.Succeeded;
};

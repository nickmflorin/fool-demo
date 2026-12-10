import { resolve } from 'node:path';

import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { ReaderDrafts, SessionTranscript } from '@tooling/monorepo/model';

import type { ReaderDraftsEnvironment } from './types.mts';

import { parseReaderDraftsArguments } from './arguments.mts';
import { ReaderDraftsCommandName, ReaderDraftsExitStatus } from './constants.mts';

/**
 * Runs the reader-drafts command over the transcripts of the sessions the environment names: writes
 * the named readers' and triagers' drafts under the output directory, a file per part, prints each
 * agent's draft counts, a line for each draft whose body's badge disagreed with its rated severity
 * and the path of each file, and returns the exit status.
 *
 * The command fails with nothing written where the environment's `sessionIds` is null.
 */
export const main = (
  argv: readonly string[],
  { projectsDirectory, sessionIds, workingDirectory }: ReaderDraftsEnvironment,
): ReaderDraftsExitStatus | ReturnType<typeof exitStatusOf> => {
  const { data, error } = parseReaderDraftsArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (sessionIds === null) {
    stdout.error(
      `${ReaderDraftsCommandName}: CLAUDE_CODE_SESSION_ID is unset, so no transcript was read ` +
        'and nothing was written.',
    );
    return ReaderDraftsExitStatus.Failed;
  }
  const drafts = ReaderDrafts.of({
    directory: resolve(workingDirectory, data.out),
    pullRequest: data.pullRequest,
    readers: data.readers,
    transcripts: SessionTranscript.forSessions({ projectsDirectory, sessionIds }),
    triagers: data.triagers,
  });
  const written = drafts.write();
  if (written.error !== undefined) {
    stdout.error(`${ReaderDraftsCommandName}: nothing was written.\n${written.error.message}`);
    return ReaderDraftsExitStatus.Failed;
  }
  stdout.write(drafts.summary);
  return ReaderDraftsExitStatus.Succeeded;
};

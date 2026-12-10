import { resolve } from 'node:path';

import { exitStatusOf } from '@larder/node-lib/cli';
import { WriterWorktree } from '@tooling/monorepo/model';

import type { ReleaseWriterArguments, ReleaseWriterEnvironment } from './types.mts';

import { parseReleaseWriterArguments } from './arguments.mts';
import { ReleaseWriterExitStatus } from './constants.mts';

const releaseWriter = (
  { branch, head, scratchBranch, worktree }: ReleaseWriterArguments,
  { checkoutRoot, git, output, stamp }: ReleaseWriterEnvironment,
): 0 | 1 | 3 => {
  const writer = WriterWorktree.read({
    branch,
    checkoutRoot,
    git,
    head,
    path: resolve(checkoutRoot, worktree),
    scratchBranch,
    stamp,
  });
  if (writer.error !== undefined) {
    output.error(writer.error.message);
    return ReleaseWriterExitStatus.Refused;
  }
  const release = writer.data.release();
  if (release.error !== undefined) {
    output.error(release.error.message);
    return ReleaseWriterExitStatus.Kept;
  }
  output.log(writer.data.releasedLine);
  return 0;
};

/**
 * Runs the release of a writer's worktree from the command line.
 *
 * @param {readonly string[]} argv The command's arguments, without the node binary and the script.
 * @param {ReleaseWriterEnvironment} environment What the command reads and acts on outside itself.
 *
 * @returns {0 | 1 | 2 | 3}
 *   The exit status: 0 once released, 1 where the worktree was refused, 2 on a usage error and 3
 *   where origin does not hold the writer's head and the worktree is kept.
 */
export const main = (
  argv: readonly string[],
  environment: ReleaseWriterEnvironment,
): 0 | 1 | 2 | 3 => {
  const parsed = parseReleaseWriterArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => environment.output.error(text),
      out: text => environment.output.log(text),
    });
  }
  return releaseWriter(parsed.data, environment);
};

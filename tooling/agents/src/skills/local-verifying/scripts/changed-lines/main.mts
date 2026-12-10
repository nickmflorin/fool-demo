import { readFileSync } from 'node:fs';

import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { mergeBase } from '@tooling/github/git/changes';
import { Repository } from '@tooling/monorepo/model';

import { trackedBranchChangeOf, writeChangedLinesDocument } from '../../branch-change.mts';

const CommandName = 'changed-lines';

const ChangedLinesCommand = Command.named(CommandName)
  .option('--base <ref>', 'the ref whose merge base with HEAD is the change base')
  .option('--files-from <file>', 'a file listing the paths to read, one per line')
  .option('--out <file>', 'the file the changed-lines document is written to');

const listedFilesOf = (path: string): readonly string[] =>
  readFileSync(path, 'utf8')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '');

/**
 * Writes the changed-lines document the arguments describe. A help request prints the help text to
 * stdout, and invalid input prints its message to stderr.
 *
 * @param {readonly string[]} argv The arguments after the script's path.
 * @param {string} root The checkout the change is read in.
 *
 * @returns {number}
 *   The exit status: 0 once the document is written or after help, and 2 for invalid input.
 */
export const main = (argv: readonly string[], root: string): number => {
  const { data, error } = ChangedLinesCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (
    data.options.base === undefined ||
    data.options.out === undefined ||
    data.options.filesFrom === undefined
  ) {
    stdout.error('usage: changed-lines/exec.mts --base <ref> --out <file> --files-from <file>');
    return 2;
  }
  const base = mergeBase(root, data.options.base);
  if (base === null) {
    stdout.error(
      `changed-lines: ${data.options.base} shares no history with HEAD, so there is no base.`,
    );
    return 2;
  }
  const repository = Repository.at(root);
  writeChangedLinesDocument(
    data.options.out,
    trackedBranchChangeOf(repository, {
      base,
      files: listedFilesOf(data.options.filesFrom),
    }),
  );
  return 0;
};

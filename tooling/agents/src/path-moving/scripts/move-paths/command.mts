import { collectedValues, Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { Paths } from '@tooling/monorepo/config/paths';
import type { IRepository } from '@tooling/monorepo/model';

import type { MovePair } from '../../remap.mts';

import { movePaths } from '../../move.mts';

const pairsOf = (positional: readonly string[]): MovePair[] => {
  if (positional.length === 0 || positional.length % 2 !== 0) {
    throw new Error('Give each path to move and where it goes, as pairs.');
  }
  return positional.flatMap((from, index) =>
    index % 2 === 0 ? [{ from, to: positional.slice(index + 1, index + 2).join('') }] : [],
  );
};

const CommandName = 'move:paths';

const MovePathsParser = Command.named(CommandName)
  .argument('[paths...]', 'each path to move followed by where it goes')
  .option('--dry-run', 'report what would change and move nothing')
  .option('--skip <prefix>', 'leave every file under the prefix alone', collectedValues);

/**
 * Runs the move and prints what it did.
 *
 * @param {readonly string[]} args The arguments after the command's name.
 * @param {IRepository} repository The checkout the command runs in.
 *
 * @returns {number}
 *   The exit status: 2 for invalid arguments, 1 where a relative specifier in a moved file names no
 *   tracked file, otherwise 0, which is also the status after printing help.
 */
export const movePathsCommand = (args: readonly string[], repository: IRepository): number => {
  const { data, error } = MovePathsParser.parseArguments(args);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const report = movePaths({
    cwd: repository.root,
    dryRun: data.options.dryRun === true,
    pairs: pairsOf(data.positionals[0]),
    skip: [Paths.docs['engineering-journal'].withTrailingSlash, ...(data.options.skip ?? [])],
  });
  const lines = [
    ...report.moved.map(({ from, to }) => `moved ${from} -> ${to}`),
    ...report.rewritten.map(({ count, file }) => `rewrote ${String(count)} in ${file}`),
    ...report.unresolved.map(
      ({ file, line, text }) => `unresolved ${file}:${String(line)} names "${text}"`,
    ),
    ...report.listed.map(({ file, line, text }) => `left ${file}:${String(line)}: ${text}`),
  ];
  stdout.write(lines.join('\n'));
  return report.unresolved.length === 0 ? 0 : 1;
};

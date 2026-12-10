import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { baseOf } from '@tooling/github/git/changes';
import { git, linesOf } from '@tooling/github/git/runner';

import type { BaseUpdateQuery } from './types.mts';

/**
 * Defines the entries of a tree that {@link treeEntries} lists.
 */
export interface TreeEntriesQuery {
  readonly paths: readonly string[];
  readonly root: string;
  readonly tree: string;
}

export const gitLines = (root: string, args: readonly string[]): string[] =>
  linesOf(git(args, { cwd: root }));

export const treeEntries = ({ paths, root, tree }: TreeEntriesQuery): Map<string, string> =>
  new Map(
    gitLines(root, ['ls-tree', tree, '--', ...paths]).map(line => [
      line.split('\t')[1],
      line.split('\t')[0].split(' ')[2],
    ]),
  );

/**
 * Resolves the commit HEAD forked at from the ref the branch is measured against: the flag, then
 * the base its pull request targets, then `origin/main`.
 *
 * @throws {Error} If HEAD shares no merge base with that ref.
 */
export const resolveBase = (root: string, flag: string | undefined): string => {
  const { commit, ref } = baseOf(root, flag === undefined ? {} : { ref: flag });
  if (commit === null) {
    throw new Error(`HEAD shares no merge base with ${ref}; pass --base <ref>.`);
  }
  return commit;
};

/**
 * Reads the ISO instant since which HEAD has held the newest base commit it carries, or undefined
 * where the query names a `--since` commit or the reflog holds no such time. A failed git read
 * warns and reads undefined.
 *
 * A merge of the base, or a rebase onto it, brings in changes the branch did not make, so a run
 * made before it is not a repeat of a run made after it.
 */
export const baseTakenAtOf = ({ base, client, since }: BaseUpdateQuery): string | undefined => {
  if (since !== undefined) {
    return undefined;
  }
  const taken = client.getBaseUpdateTime(base);
  if (taken.error !== undefined) {
    stdout.warn('note: the last base update could not be read, so the round is not reset', {
      cause: taken.error,
    });
    return undefined;
  }
  return taken.data;
};

/**
 * Builds the `--ignore-path` flags that name the committed Prettier ignore file and the per-machine
 * one, each where it exists.
 */
export const prettierIgnoreFlags = (root: string): string =>
  ['.prettierignore', '.prettierignore.local']
    .filter(file => existsSync(join(root, file)))
    .map(file => `--ignore-path ./${file}`)
    .join(' ');

export const toolAvailable = (tool: string): boolean =>
  spawnSync('sh', ['-c', `command -v ${tool}`]).status === 0;

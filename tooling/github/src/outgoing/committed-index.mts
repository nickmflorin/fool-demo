import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { entriesOf, git } from '../git/index.mts';

import { gitOverPaths } from './stashes.mts';

const diffPathsOf = (args: readonly string[], root: string): Set<string> =>
  new Set(entriesOf(git(['diff', '--name-only', '-z', '--no-renames', ...args], { cwd: root })));

/**
 * Puts the index entries of the files HEAD just committed or deleted back to HEAD where a pathspec
 * commit left them as they stood before the pre-commit hook ran, and leaves the working tree alone.
 *
 * Git writes the real index for a pathspec commit (`git commit -- <paths>`) before the pre-commit
 * hook runs, while the hook's changes reach only the temporary index the commit is made from. The
 * real index then keeps the text from before a fix, or still holds a file the hook removed, and a
 * later `git add` or plain `git commit` would commit either back.
 *
 * @returns {string[]}
 *   The paths that were reset. A committed path is reset where its index entry differs from HEAD
 *   and its working tree file matches HEAD, and a path HEAD deleted is reset where the index still
 *   holds it and the working tree lacks it. A path the working tree has changed since is left as it
 *   is, because its index entry may be an edit staged on purpose.
 */
export const syncCommittedIndex = (root: string): string[] => {
  const committed = entriesOf(
    git(
      [
        'diff-tree',
        '--no-commit-id',
        '--name-only',
        '-r',
        '-z',
        '--root',
        '--no-renames',
        '--diff-filter=d',
        'HEAD',
      ],
      { cwd: root },
    ),
  );
  const staged = diffPathsOf(['--cached'], root);
  const modified = diffPathsOf(['HEAD'], root);
  const stale = committed.filter(path => staged.has(path) && !modified.has(path));
  const deleted = entriesOf(
    git(
      [
        'diff-tree',
        '--no-commit-id',
        '--name-only',
        '-r',
        '-z',
        '--root',
        '--no-renames',
        '--diff-filter=D',
        'HEAD',
      ],
      { cwd: root },
    ),
  ).filter(path => staged.has(path) && !existsSync(join(root, path)));
  const dropped = committed.filter(
    path =>
      staged.has(path) &&
      modified.has(path) &&
      existsSync(join(root, path)) &&
      entriesOf(git(['ls-files', '-z', '--', path], { cwd: root })).length === 0 &&
      git(['hash-object', '--', path], { cwd: root }).trim() ===
        git(['rev-parse', `HEAD:${path}`], { cwd: root }).trim(),
  );
  const reset = [...stale, ...dropped, ...deleted];
  if (reset.length > 0) {
    gitOverPaths(['reset', '--quiet', 'HEAD'], reset, root);
  }
  return reset;
};

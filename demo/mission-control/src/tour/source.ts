import { readFileSync, realpathSync } from 'node:fs';
import { join, relative } from 'node:path';

import { trackedFiles } from '@tooling/github/git/files';

/**
 * Defines what the tour may show of a repository: the paths git tracks, and their lines.
 */
export interface TourSource {
  files: readonly string[];
  /**
   * Returns a tracked file's lines, without the empty one after its last line break.
   */
  read(path: string): readonly string[];
}

/**
 * Opens a repository's tracked files, as they are on disk.
 */
export const openSource = (repository: string): TourSource => {
  const root = realpathSync(repository);
  const files = trackedFiles(root);
  const tracked = new Set(files);
  return {
    files,
    read: path => {
      // A tracked link can point at a file git ignores, so what it leads to is checked too.
      const target = realpathSync(join(root, path));
      if (!tracked.has(relative(root, target))) {
        throw new Error(`${path} leads to a file git does not track`);
      }
      return readFileSync(target, 'utf8').replace(/\n$/, '').split('\n');
    },
  };
};

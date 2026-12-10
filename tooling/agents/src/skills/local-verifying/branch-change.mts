import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { changedLines } from '@tooling/github/git';
import { filesAtRevisions, pathsAtRevision } from '@tooling/github/git/revisions';
import type { FileChangeData, IBranchChange, IRepository } from '@tooling/monorepo/model';

import { layoutOnlyHunksOf } from './layout.mts';

/**
 * Builds the change a branch made to the given head paths since a base, comparing a moved file with
 * the path it had at the base.
 */
export const branchChangeOf = (
  repository: IRepository,
  base: string,
  files: readonly string[],
): IBranchChange => {
  const changes = Array.from(
    changedLines(repository.root, { files, since: base }),
    ([path, { basePath, hunks }]) => ({ basePath, hunks, path }),
  );
  const atBase = pathsAtRevision(
    repository.root,
    base,
    changes.map(change => change.basePath),
  );
  const baseTexts = new Map(
    filesAtRevisions(
      repository.root,
      changes.flatMap(change =>
        atBase.has(change.basePath) && change.hunks.length > 0
          ? [{ path: change.basePath, revision: base }]
          : [],
      ),
    ).map(({ content, path }) => [path, content]),
  );
  return repository.branchChange(
    base,
    changes.map(({ basePath, hunks, path }): FileChangeData => {
      const baseText = baseTexts.get(basePath);
      return {
        basePath: atBase.has(basePath) ? basePath : null,
        hunks,
        layoutOnlyHunks:
          typeof baseText === 'string'
            ? layoutOnlyHunksOf(hunks, {
                baseText,
                headText: readFileSync(join(repository.root, path), 'utf8'),
              })
            : [],
        path,
      };
    }),
  );
};

/**
 * Defines what {@link trackedBranchChangeOf} builds a change from.
 */
export interface TrackedBranchChangeOptions {
  /**
   * The commit the change is measured from.
   */
  readonly base: string;
  /**
   * The repository-relative paths to include, of which only the tracked ones are read.
   */
  readonly files: readonly string[];
}

/**
 * Builds the change a branch made since a base to the tracked files among those given, each once.
 *
 * Git has no base-side diff for a file it does not track, so a file a CI run generated would
 * otherwise read as wholly new, every line of it changed.
 */
export const trackedBranchChangeOf = (
  repository: IRepository,
  { base, files }: TrackedBranchChangeOptions,
): IBranchChange => {
  const tracked = new Set(repository.trackedPaths);
  return branchChangeOf(repository, base, [...new Set(files.filter(file => tracked.has(file)))]);
};

/**
 * Writes a change's changed-lines document as JSON to a path, creating its parent directories.
 */
export const writeChangedLinesDocument = (path: string, change: IBranchChange): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(change.document));
};

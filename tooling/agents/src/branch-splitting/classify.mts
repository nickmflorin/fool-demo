import { git } from '@tooling/github/git/runner';

import { changesFor, entriesAfter } from './changes.mts';
import { danglingReferences } from './references.mts';
import { differingPaths, treeEntriesOf } from './tree.mts';

export interface ClassifyArgs {
  readonly base: string;
  readonly cwd: string;
  /**
   * The paths already chosen for the base, which count as present when a reference is judged.
   */
  readonly included: readonly string[];
  readonly source: string;
}

/**
 * Defines one path the source changed from the base, and what its text names that a base holding
 * the chosen paths would lack.
 */
export interface Classification {
  /**
   * The files the path's text names that only the source holds. A path with none can join the base
   * as it is, and one with any joins once those files do, or with a rewrite, or stays with the
   * source.
   */
  readonly dangling: readonly string[];
  readonly path: string;
  readonly status: 'added' | 'deleted' | 'modified';
}

/**
 * Classifies every path the source changed from the base by the files its text names that a base
 * holding the chosen paths would lack.
 *
 * @returns {Classification[]} One entry per changed path, sorted by path.
 */
export const classifyChanges = ({
  base,
  cwd,
  included,
  source,
}: ClassifyArgs): Classification[] => {
  const baseTree = treeEntriesOf({ cwd, ref: base });
  const sourceTree = treeEntriesOf({ cwd, ref: source });
  const result = entriesAfter(
    baseTree,
    changesFor({ parent: baseTree, paths: included, source: sourceTree }),
  );
  return differingPaths(baseTree, sourceTree).map((path): Classification => {
    const entry = sourceTree.get(path);
    if (entry === undefined) {
      return { dangling: [], path, status: 'deleted' };
    }
    const text = entry.mode === '160000' ? '' : git(['cat-file', 'blob', entry.object], { cwd });
    return {
      dangling: text.includes('\0') ? [] : danglingReferences({ result, source: sourceTree, text }),
      path,
      status: baseTree.has(path) ? 'modified' : 'added',
    };
  });
};

import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { IWorkspace } from '../model/index.mts';

/**
 * Defines the folder names that hold a module's entry folders.
 *
 * The top-level `src/scripts/` that predates the entry-folder shape is a legacy folder rather than
 * an entry container, which is why only a folder inside a module is read.
 */
const EntryContainers = new Set(['scripts', 'validation']);

const ExecParents = new Set(['hooks', ...EntryContainers]);

const SkippedDirectories = new Set(['dist', 'node_modules']);

const ExecFile = 'exec.mts';

interface SourceEntry {
  readonly isDirectory: boolean;
  readonly segments: readonly string[];
}

const entriesUnder = (directory: string, prefix: readonly string[] = []): SourceEntry[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const segments = [...prefix, entry.name];
    if (!entry.isDirectory()) {
      return [{ isDirectory: false, segments }];
    }
    return SkippedDirectories.has(entry.name)
      ? []
      : [{ isDirectory: true, segments }, ...entriesUnder(join(directory, entry.name), segments)];
  });

/**
 * Checks that a tooling workspace's entry containers hold only entry folders, and that an
 * `exec.mts` sits only in one.
 *
 * @see docs/wiki/practices/monorepo/structure/packages/tooling/modules.md
 *
 * @param {Pick<IWorkspace, 'directoryOf' | 'holds' | 'isToolingPackage' | 'name' | 'pathOf'>}
 *   workspace The workspace whose sources are read.
 *
 * @returns {string[]}
 *   One error per loose file, entry folder without an `exec.mts`, or stray `exec.mts`.
 */
export const checkModuleShape = (
  workspace: Pick<IWorkspace, 'directoryOf' | 'holds' | 'isToolingPackage' | 'name' | 'pathOf'>,
): string[] => {
  if (!workspace.isToolingPackage || !workspace.holds('src')) {
    return [];
  }
  const entries = entriesUnder(workspace.directoryOf('src'));
  const files = new Set(
    entries.filter(entry => !entry.isDirectory).map(entry => entry.segments.join('/')),
  );
  const containerChildren = entries.filter(entry => {
    const container = entry.segments.at(-2);
    return entry.segments.length >= 3 && container !== undefined && EntryContainers.has(container);
  });
  const containerErrors = containerChildren.flatMap(entry => {
    if (!entry.isDirectory) {
      return [
        `${workspace.name}: ${workspace.pathOf('src', ...entry.segments)} is a file in an entry ` +
          'container, and an entry is a folder holding exec.mts',
      ];
    }
    return files.has([...entry.segments, ExecFile].join('/'))
      ? []
      : [
          `${workspace.name}: ${workspace.pathOf('src', ...entry.segments)} holds no exec.mts, ` +
            'and an entry folder holds one',
        ];
  });
  const strayErrors = entries
    .filter(entry => !entry.isDirectory && entry.segments.at(-1) === ExecFile)
    .filter(entry => {
      const parent = entry.segments.at(-2);
      const grandparent = entry.segments.at(-3);
      return !(parent === 'hooks' || (grandparent !== undefined && ExecParents.has(grandparent)));
    })
    .map(
      entry =>
        `${workspace.name}: ${workspace.pathOf('src', ...entry.segments)} is an exec.mts outside ` +
        'an entry folder',
    );
  return [...containerErrors, ...strayErrors];
};

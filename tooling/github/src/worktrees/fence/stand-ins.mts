/**
 * Writes the stand-in a worktree's module lookup lands on in place of a package of the primary
 * checkout, whole and under a staging name, so a session resolving through the fence while an
 * install writes it never sees a half-written one.
 *
 * Only Node builtins and relative paths are imported, because resolving a package by name is the
 * lookup this module fences.
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { reportFence } from './report.mts';

/**
 * Defines the stem of the two files every stand-in resolves to.
 *
 * The compiler and the runtime both print the resolved path in their error, so the stem is named
 * for what the resolution did and the path reads as the diagnosis.
 */
export const FenceStem = 'resolved-outside-this-worktree';

/**
 * Defines the format every stand-in's manifest is stamped with, raised whenever what this module
 * writes for a package changes.
 *
 * Every checkout's install reconciles the fence with its own branch's copy of this module, so a
 * stand-in stamped with a later format than the running one is left as it is: rewriting it would
 * undo a correction a later branch carries. A stand-in with no stamp predates the format.
 */
export const FenceFormat = 1;

/**
 * Defines the declaration file every stand-in's types resolve to.
 *
 * The file declares no module, so an import binding a name from it fails with the compiler's "is
 * not a module" error. A declaration with a type error would be silent instead, because the
 * repository's compiler options skip checking declaration files.
 */
const Declaration = [
  '// This package is not installed in this worktree. The import climbed out of the',
  "// worktree's own node_modules and reached the fence under .claude/worktrees/node_modules,",
  "// which stands in for the primary checkout's copy so the worktree fails here the way CI does.",
  '//',
  '// Install the worktree with `yarn install`, or seed one that has no node_modules with',
  '// `node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts`.',
  '',
].join('\n');

const FenceDeclaration = `./${FenceStem}.d.ts`;

const FenceRuntime = `./${FenceStem}.cjs`;

const FenceTarget = { default: FenceRuntime, types: FenceDeclaration };

const RuntimeTarget = { default: FenceRuntime };

/**
 * Builds a stand-in's manifest.
 *
 * The `exports` map answers every resolver that reads one, offering the declaration only where the
 * primary's copy has one, per {@link untypedSubpaths}. TypeScript's `node10` resolution ignores
 * `exports`, so it reaches the stand-in through `types` for the package root and through
 * `typesVersions` for a subpath, and would otherwise walk on to the primary's copy.
 *
 * @param {string} name The package the stand-in is for.
 * @param {readonly string[]} untyped The subpaths the primary's copy offers without a declaration.
 */
export const manifestOf = (name: string, untyped: readonly string[]): string =>
  `${JSON.stringify(
    {
      description: "Stands in for the primary checkout's copy, which no worktree may resolve.",
      exports: {
        '.': untyped.includes('.') ? RuntimeTarget : FenceTarget,
        ...Object.fromEntries(
          untyped.filter(subpath => subpath !== '.').map(subpath => [subpath, RuntimeTarget]),
        ),
        './*': FenceTarget,
      },
      fenceFormat: FenceFormat,
      main: FenceRuntime,
      name,
      private: true,
      types: FenceDeclaration,
      typesVersions: { '*': { '*': [FenceDeclaration] } },
    },
    null,
    2,
  )}\n`;

const runtimeOf = (name: string): string =>
  `throw new Error(${JSON.stringify(
    `"${name}" is not installed in this worktree: the lookup climbed out of the worktree and ` +
      'reached the fence under .claude/worktrees/node_modules, where CI would find nothing. Run ' +
      "'yarn install' in the worktree, or 'node " +
      "tooling/github/src/worktrees/scripts/setup-worktree/exec.mts' in one that has no " +
      'node_modules.',
  )});\n`;

/**
 * Defines the error codes a rename into place fails with when another install moved its own copy of
 * the stand-in there between this writer's removal of the target and its rename.
 *
 * POSIX lets a rename onto a non-empty directory fail with either `ENOTEMPTY` or `EEXIST`, and a
 * branch whose reconciliation predates the check on a running writer's staging name can sweep the
 * staging directory away first, which fails the rename with `ENOENT`.
 */
const LostRaceCodes = ['EEXIST', 'ENOENT', 'ENOTEMPTY'] as const;

type LostRaceCode = (typeof LostRaceCodes)[number];

const isLostRaceCode = (value: unknown): value is LostRaceCode =>
  LostRaceCodes.includes(value as LostRaceCode);

const placeStandIn = (target: string, name: string, manifest: string): void => {
  const staging = join(dirname(target), `.staging-${basename(target)}-${String(process.pid)}`);
  rmSync(staging, { force: true, recursive: true });
  mkdirSync(staging, { recursive: true });
  writeFileSync(join(staging, 'package.json'), manifest);
  writeFileSync(join(staging, `${FenceStem}.d.ts`), Declaration);
  writeFileSync(join(staging, `${FenceStem}.cjs`), runtimeOf(name));
  rmSync(target, { force: true, recursive: true });
  try {
    renameSync(staging, target);
  } catch (error) {
    /* istanbul ignore if -- only an I/O or permission failure takes this branch, which no fixture
       can produce and on which the install stops. Permanent by design. */
    if (!(error instanceof Error && 'code' in error && isLostRaceCode(error.code))) {
      throw error;
    }
    reportFence(
      `Another install raced this one for ${target}, so another install's copy stands or the ` +
        'write is made again.',
      error,
    );
    rmSync(staging, { force: true, recursive: true });
  }
};

/**
 * Writes one stand-in under a staging name and renames it into place.
 *
 * Worktree sessions resolve through the fence while an install reconciles it, so a stand-in has to
 * appear whole: a half-written one lets the compiler's walk through to the primary's copy, and
 * fails Node's with an error that does not name the fence.
 *
 * A branch whose reconciliation predates the check on a running writer's staging name can sweep the
 * staging directory away after this writer has removed the old stand-in, so a write that leaves
 * nothing in place is made once more rather than leaving the package unfenced until the next
 * install.
 *
 * @returns {boolean} Whether a stand-in is in place once the writes are made.
 */
export const writeStandIn = (fenceRoot: string, name: string, manifest: string): boolean => {
  const target = join(fenceRoot, name);
  placeStandIn(target, name, manifest);
  if (existsSync(target)) {
    return true;
  }
  placeStandIn(target, name, manifest);
  if (existsSync(target)) {
    return true;
  }
  reportFence(
    `The fence found no stand-in in place for ${name} after writing it twice, so a worktree ` +
      "resolves the primary's copy of it until 'yarn install' runs again.",
  );
  return false;
};

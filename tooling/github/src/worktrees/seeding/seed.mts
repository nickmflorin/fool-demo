import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { SeedContext, SeedOutput } from './context.mts';
import type { FenceChange } from '../fence/reconcile.mts';
import type { Dirent } from 'node:fs';

import { extendFence, reconcileFence } from '../fence/reconcile.mts';

import { resolveRoots } from './context.mts';
import { placeAtomically } from './copy.mts';
import { NamedSeeds, seedLocalCorpus } from './local-corpus.mts';

/**
 * Defines the names no pass descends into: machine specific, and large enough that descending into
 * them costs more than everything else here combined.
 *
 * The directory `.claude` can still hold what removed worktrees left behind, which has no `.git` of
 * its own to mark it as another checkout, so descending into it would seed another branch's build
 * output.
 */
const PrunedNames = new Set([
  '.claude',
  '.git',
  '.intlayer',
  '.yarn',
  'build',
  'coverage',
  'node_modules',
]);

/**
 * Defines the passes over the primary checkout, in the order they seed.
 *
 * The compiled libraries come first: the ones that resolve through main/types/exports into `dist/`
 * resolve as `any` without it, and a consumer's tests fail outright.
 *
 * The `*.tsbuildinfo` caches outside `dist/` are left behind, because the compiler's incremental
 * mode re-checks a file whose text changed and never one whose imports resolve somewhere new, so a
 * cache written in the primary, which has no fence above it, replays the primary's verdict over a
 * worktree's unchanged sources and passes a typecheck that fails in CI. The source stamp inside a
 * library's `dist/` rides along with the `dist` pass, because `libs:check` compares it against the
 * library's `src/`.
 */
const SeedPasses: readonly ((entry: Dirent) => boolean)[] = [
  entry => entry.isDirectory() && entry.name === 'dist',
  entry => entry.isFile() && entry.name.startsWith('.env'),
];

const isCheckoutRoot = (directory: string): boolean => existsSync(join(directory, '.git'));

const findPaths = (root: string, matches: (entry: Dirent) => boolean, directory = ''): string[] =>
  readdirSync(join(root, directory), { withFileTypes: true })
    .filter(entry => !PrunedNames.has(entry.name))
    .flatMap(entry => {
      const path = join(directory, entry.name);
      const descends = entry.isDirectory() && !isCheckoutRoot(join(root, path));
      return [
        ...(matches(entry) ? [path] : []),
        ...(descends ? findPaths(root, matches, path) : []),
      ];
    });

const reportFence = (output: SeedOutput, { added, removed }: FenceChange): void => {
  if (added.length > 0 || removed.length > 0) {
    const counts = `${String(added.length)} added, ${String(removed.length)} removed`;
    output.stdout(`setup-worktree: fence at .claude/worktrees/node_modules: ${counts}.`);
  }
};

export const SeedFailureLine = 'setup-worktree: seeding failed (continuing)';

const FenceFailureLine =
  "setup-worktree: fence update failed (continuing); run 'yarn install' here";

const extendFenceReportingFailure = (output: SeedOutput, mainRoot: string): void => {
  let change: FenceChange;
  try {
    change = extendFence(mainRoot);
  } catch (error) {
    output.stderr(FenceFailureLine);
    output.stderr(`  ${String(error)}`);
    return;
  }
  reportFence(output, change);
};

const seedWorktree = (context: SeedContext): void => {
  const { output } = context;
  const { mainRoot, worktreeRoot } = resolveRoots(context);
  if (worktreeRoot === mainRoot) {
    output.stdout(`setup-worktree: in the primary worktree (${mainRoot}); nothing to copy.`);
    reportFence(output, reconcileFence(mainRoot));
    return;
  }
  output.stdout(`setup-worktree: seeding ${worktreeRoot}`);
  output.stdout(`                from      ${mainRoot}`);

  const seed = (relative: string): void => {
    const source = join(mainRoot, relative);
    const target = join(worktreeRoot, relative);
    if (!existsSync(source) || existsSync(target)) {
      return;
    }
    mkdirSync(dirname(target), { recursive: true });
    placeAtomically(source, target);
    output.stdout(`  + ${relative}`);
  };

  for (const relative of NamedSeeds) {
    seed(relative);
  }
  for (const pass of SeedPasses) {
    for (const relative of findPaths(mainRoot, pass)) {
      seed(relative);
    }
  }
  seedLocalCorpus(context, { mainRoot, worktreeRoot });
  extendFenceReportingFailure(output, mainRoot);
  output.stdout('setup-worktree: done.');
};

/**
 * Seeds a worktree from the primary checkout, reporting a failure rather than throwing it, because
 * the seeding runs inside `yarn install` and a checkout hook, and nothing it does may fail either.
 *
 * @param {SeedContext} context The environment, the git runner and the output streams.
 */
export const main = (context: SeedContext): void => {
  try {
    seedWorktree(context);
  } catch (error) {
    const causes: readonly unknown[] = error instanceof AggregateError ? error.errors : [error];
    context.output.stderr(SeedFailureLine);
    for (const cause of causes) {
      context.output.stderr(`  ${String(cause)}`);
    }
  }
};

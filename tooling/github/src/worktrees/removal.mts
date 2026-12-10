import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import type { Result } from '@tooling/lib/errors';
import { escapeRegExp } from '@tooling/lib/regexp';
import { Paths } from '@tooling/monorepo/config/paths';

import type { WorktreeRoots } from './seeding/context.mts';
import type { SeedLedger } from './seeding/seed-ledger.mts';
import type { Dirent } from 'node:fs';

import { git } from '../git/index.mts';

import { classifyLocalCopy, isCopiedLocalPath, LocalCopyClassModels } from './seeding/classify.mts';
import { openSeedLedger } from './seeding/seed-ledger.mts';

const SeededIgnoredPatterns = [
  /(^|\/)node_modules\//,
  /(^|\/)\.yarn\//,
  /(^|\/)dist\//,
  /\.tsbuildinfo$/,
  new RegExp(`^${escapeRegExp(Paths.claude['settings-local'].path)}$`),
  new RegExp(`^${escapeRegExp(Paths['claude-local-md'].path)}$`),
  new RegExp(`^${escapeRegExp(Paths.claude.local.path)}/?$`),
  new RegExp(String.raw`^${escapeRegExp(Paths.skills.path)}/[^/]+\.local/?$`),
] as const;

/**
 * Defines the environment files seeding copies from the primary checkout, which restores one only
 * where the primary holds the same bytes, so a hand-written or edited one is lost with the
 * worktree.
 */
const EnvFilePattern = /(^|\/)\.env[^/]*$/;

/**
 * Defines the ignored output a tool writes again on its next run, which a removal may discard.
 *
 * Nearly every worktree accumulates some of these, so a removal that refused them would refuse
 * almost every worktree and leave the clone to fill up.
 */
const RegeneratedIgnoredPatterns = [
  /(^|\/)\.cache\//,
  /(^|\/)\.husky\/_\//,
  /(^|\/)\.eslintcache[^/]*$/,
  /(^|\/)\.prettiercache$/,
  /(^|\/)\.cspellcache$/,
  /(^|\/)coverage\//,
  /(^|\/)\.coverage$/,
  /(^|\/)build\//,
  /(^|\/)\.intlayer\//,
  /(^|\/)\.react-router\//,
  /(^|\/)__pycache__\//,
  /(^|\/)\.pytest_cache\//,
  /(^|\/)\.ruff_cache\//,
  /(^|\/)\.venv\//,
  /\.egg-info\/$/,
] as const;

/**
 * Defines one piece of ignored content a worktree removal would lose.
 */
export interface IgnoredLoss {
  readonly description: string;
  /**
   * The name a removal that discards this loss reports it under, set where several losses under one
   * ignored directory are discarded as the directory.
   */
  readonly discardedAs?: string;
  /**
   * Whether a removal asked to discard ignored files may discard this one.
   *
   * Content that cannot be shown safe to delete is never discardable, as a product decision. A
   * nested checkout is the case that matters: it is a worktree of its own, and its uncommitted work
   * is held by no branch ref, so it would be lost with its parent and nothing would report it.
   */
  readonly isDiscardable: boolean;
}

/**
 * Defines what a caller allows a worktree removal to lose.
 */
export interface RemovalVerdictOptions {
  readonly discardIgnored: boolean;
}

interface IgnoredEntryArgs {
  readonly entry: string;
  readonly ledger: SeedLedger;
  readonly roots: WorktreeRoots;
}

const mainCheckoutOf = (worktree: string): string =>
  dirname(
    git(['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: worktree }).trim(),
  );

/**
 * Resolves the copied local entry an ignored path belongs to: the nearest of the path and the
 * directories above it that the ledger records, since a marked directory is recorded as one entry
 * while git lists the files beneath it, or the path itself where none is recorded.
 */
const copiedEntryOf = (entry: string, ledger: SeedLedger): string => {
  const path = entry.replace(/\/$/, '');
  for (let relative = path; relative !== '.'; relative = dirname(relative)) {
    if (ledger.record[relative] !== undefined) {
      return relative;
    }
  }
  return path;
};

const childrenOf = (directory: string): Result<Dirent[], Error> => {
  try {
    return { data: readdirSync(directory, { withFileTypes: true }) };
  } catch (error) {
    return { error: new Error(messageOf(error), { cause: error }) };
  }
};

const envFileLossOf = (
  entry: string,
  { mainRoot, worktreeRoot }: WorktreeRoots,
): IgnoredLoss | null => {
  const primary = join(mainRoot, entry);
  try {
    return existsSync(primary) &&
      readFileSync(primary).equals(readFileSync(join(worktreeRoot, entry)))
      ? null
      : { description: entry, isDiscardable: true };
  } catch (error) {
    return { description: `${entry} (${messageOf(error)})`, isDiscardable: false };
  }
};

const isSeededStoreLink = ({ mainRoot, worktreeRoot }: WorktreeRoots): boolean => {
  const link = join(worktreeRoot, Paths.store.data.path);
  return (
    lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink() === true &&
    readlinkSync(link) === join(mainRoot, Paths.store.data.path)
  );
};

const lossOf = ({ entry, ledger, roots }: IgnoredEntryArgs): IgnoredLoss | null => {
  const isRecordedSettings =
    entry === Paths.claude['settings-local'].path &&
    ledger.record[Paths.claude['settings-local'].path] !== undefined;
  if (isCopiedLocalPath(entry) || isRecordedSettings) {
    const copyClass = classifyLocalCopy({ ledger, relative: copiedEntryOf(entry, ledger), roots });
    return LocalCopyClassModels[copyClass].kept
      ? { description: `${entry} (${copyClass})`, isDiscardable: true }
      : null;
  }
  if (Paths.store.data.contains(entry)) {
    return isSeededStoreLink(roots) ? null : { description: entry, isDiscardable: true };
  }
  if (EnvFilePattern.test(entry)) {
    return envFileLossOf(entry, roots);
  }
  const isRestoredByPattern = [...SeededIgnoredPatterns, ...RegeneratedIgnoredPatterns].some(
    pattern => pattern.test(entry),
  );
  if (isRestoredByPattern) {
    return null;
  }
  const directory = join(roots.worktreeRoot, entry);
  if (!entry.endsWith('/')) {
    return { description: entry, isDiscardable: true };
  }
  if (existsSync(join(directory, '.git'))) {
    return { description: entry, isDiscardable: false };
  }
  const listing = childrenOf(directory);
  if (listing.error !== undefined) {
    return { description: `${entry} (${messageOf(listing.error)})`, isDiscardable: false };
  }
  const losses = listing.data
    .map(child =>
      lossOf({ entry: `${entry}${child.name}${child.isDirectory() ? '/' : ''}`, ledger, roots }),
    )
    .filter(loss => loss !== null);
  const blocking = losses.find(loss => !loss.isDiscardable);
  if (blocking !== undefined) {
    return blocking;
  }
  return losses.length > 0
    ? {
        description: losses.map(loss => loss.description).join(', '),
        discardedAs: entry,
        isDiscardable: true,
      }
    : null;
};

/**
 * Lists the ignored content a worktree holds that nothing would put back, each loss marked by
 * whether a removal may discard it.
 *
 * Git decides a worktree is clean from its tracked status, which says nothing about ignored files,
 * so a removal that consulted git alone would take a worktree's `.env` files and local notes with
 * the directory and report success. The listing asks for matching paths because git's default one
 * collapses a directory holding nothing but ignored content into the directory's own name, which no
 * pattern here names.
 */
export const ignoredLossesOf = (path: string): readonly IgnoredLoss[] => {
  let ledger: SeedLedger;
  try {
    ledger = openSeedLedger(path);
  } catch (error) {
    return [{ description: `the seed ledger (${messageOf(error)})`, isDiscardable: false }];
  }
  const roots: WorktreeRoots = { mainRoot: mainCheckoutOf(path), worktreeRoot: path };
  return git(['status', '--porcelain', '--ignored=matching'], { cwd: path })
    .split('\n')
    .filter(line => line.startsWith('!! '))
    .map(line => line.slice('!! '.length).trim())
    .filter(entry => entry !== '')
    .map(entry => lossOf({ entry, ledger, roots }))
    .filter(loss => loss !== null);
};

/**
 * Reports whether the pass is running inside the worktree it is about to remove.
 *
 * Git removes the directory a command is running from as readily as any other, so a pass started
 * inside a merged worktree would delete its own checkout.
 */
const isCurrentWorktree = (path: string): boolean => {
  const target = resolve(path);
  const cwd = resolve(process.cwd());
  return cwd === target || cwd.startsWith(`${target}/`);
};

/**
 * Defines whether a merged worktree may be removed: the reason it may not, or the ignored content
 * its removal discards.
 */
export type RemovalVerdict =
  | { readonly discarded: readonly string[]; readonly objection?: never }
  | { readonly discarded?: never; readonly objection: string };

/**
 * Rules on whether a merged worktree may be removed and on what its removal would discard.
 * Ignored files nothing would restore object unless the caller allows them to be discarded, and
 * ignored content a removal cannot safely discard objects either way.
 */
export const removalVerdict = (
  path: string,
  occupantOf: (path: string) => null | string,
  { discardIgnored }: RemovalVerdictOptions = { discardIgnored: false },
): RemovalVerdict => {
  if (isCurrentWorktree(path)) {
    return { objection: 'it is the checkout this command is running from' };
  }
  const occupant = occupantOf(path);
  if (occupant !== null) {
    return { objection: `session ${occupant} is working in it` };
  }
  const losses = ignoredLossesOf(path);
  const blocking = discardIgnored ? losses.filter(loss => !loss.isDiscardable) : losses;
  if (blocking.length > 0) {
    const reason = discardIgnored
      ? 'it holds ignored content a removal cannot safely discard'
      : 'it holds ignored files nothing would restore';
    return { objection: `${reason}: ${blocking.map(loss => loss.description).join(', ')}` };
  }
  return { discarded: losses.map(loss => loss.discardedAs ?? loss.description) };
};

/**
 * Removes one worktree, reporting what git said when it refused.
 *
 * The flag `--force` is deliberately absent, so git refuses a worktree holding modified or
 * untracked files, and removing a worktree leaves its branch in place, so no commit is at risk even
 * when the directory goes.
 */
/* istanbul ignore next -- removes a real worktree, which only the command run by hand does; what
   decides whether it may is `removalVerdict`, covered directly. Remove this when the git calls
   are injected. */
export const removeWorktree = (path: string): { detail: string; ok: boolean } => {
  try {
    git(['worktree', 'remove', path], { cwd: process.cwd() });
    return { detail: '', ok: true };
  } catch (error) {
    return { detail: messageOf(error).trim(), ok: false };
  }
};

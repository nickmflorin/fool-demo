import { lstatSync, mkdirSync, readdirSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { SeedContext, WorktreeRoots } from './context.mts';
import type { SeedLedger } from './seed-ledger.mts';

import { hasLocalMarker, isLocalFile } from '../../../../lib/src/local-files.mts';

import {
  classifyLocalCopy,
  isInCopiedTree,
  LocalCopyClass,
  LocalCopyClassModels,
  LocalSettingsPath,
} from './classify.mts';
import { resolveRoots } from './context.mts';
import { copyTree, isOccupied } from './copy.mts';
import { mergeLocalCopy } from './merge.mts';
import {
  closeSeedLedger,
  contentsOf,
  forgetSeeded,
  openSeedLedger,
  recordSeeded,
} from './seed-ledger.mts';

/**
 * Defines the paths seeded by name, ahead of the passes: the dependency tree and the install state
 * yarn reconciles it against, seeded as a pair because either one alone leaves yarn recomputing the
 * whole tree, and the local permission allowlist.
 */
export const NamedSeeds = ['node_modules', '.yarn/install-state.gz', LocalSettingsPath];

const LocalRootFiles = ['CLAUDE.local.md'];

const LocalCorpusTrees = ['.claude', '.rule-library', join('.github', 'instructions'), '.store'];

const LocalPrunedPaths = new Set([join('.claude', 'worktrees'), ...NamedSeeds]);

interface LocalEntry {
  readonly kind: 'copy' | 'link';
  readonly relative: string;
}

const markedPathsUnder = (root: string, directory: string): string[] =>
  readdirSync(join(root, directory), { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (LocalPrunedPaths.has(path)) {
      return [];
    }
    if (hasLocalMarker(path)) {
      return [path];
    }
    return entry.isDirectory() ? markedPathsUnder(root, path) : [];
  });

const markedPathsOf = (root: string): string[] => [
  ...LocalRootFiles.filter(relative => isOccupied(join(root, relative))),
  ...LocalCorpusTrees.filter(tree => isOccupied(join(root, tree))).flatMap(tree =>
    markedPathsUnder(root, tree),
  ),
];

const ignoredPathsOf = (
  git: SeedContext['git'],
  root: string,
  paths: readonly string[],
): ReadonlySet<string> => {
  if (paths.length === 0) {
    return new Set();
  }
  const listing = git([
    '--literal-pathspecs',
    '-C',
    root,
    'ls-files',
    '-z',
    '--others',
    '--ignored',
    '--exclude-standard',
    '--directory',
    '--',
    ...paths,
  ]);
  return new Set(listing.split('\0').map(path => path.replace(/\/$/, '')));
};

const localCorpusOf = (git: SeedContext['git'], root: string): LocalEntry[] => {
  const marked = markedPathsOf(root);
  const ignored = ignoredPathsOf(git, root, marked);
  return marked
    .filter(relative => isLocalFile(relative, path => ignored.has(path)))
    .map(
      (relative): LocalEntry => ({ kind: isInCopiedTree(relative) ? 'copy' : 'link', relative }),
    );
};

const labelOf = ({ kind, relative }: LocalEntry): string =>
  kind === 'link' ? `${relative} (linked)` : relative;

const placeLocalEntry = (
  { kind, relative }: LocalEntry,
  { mainRoot, worktreeRoot }: WorktreeRoots,
): void => {
  const source = join(mainRoot, relative);
  const target = join(worktreeRoot, relative);
  mkdirSync(dirname(target), { recursive: true });
  if (kind === 'copy') {
    copyTree(source, target);
  } else {
    symlinkSync(source, target);
  }
};

/**
 * Records the worktree's settings copy as seeded where the ledger has no record of it and it still
 * equals the primary's, which is what the seed copied.
 *
 * A worktree seeded before the ledger recorded settings has a copy that may hold edits made there,
 * so one that differs is left unrecorded.
 */
const adoptSettingsSeed = (ledger: SeedLedger, { mainRoot, worktreeRoot }: WorktreeRoots): void => {
  const copy = join(worktreeRoot, LocalSettingsPath);
  const original = join(mainRoot, LocalSettingsPath);
  if (
    ledger.record[LocalSettingsPath] === undefined &&
    isOccupied(copy) &&
    isOccupied(original) &&
    contentsOf(copy) === contentsOf(original)
  ) {
    recordSeeded(ledger, LocalSettingsPath, copy);
  }
};

/**
 * Seeds a worktree with the primary's local corpus, leaving every path the worktree already holds
 * alone.
 *
 * @param {SeedContext} context The environment, the git runner and the output streams.
 * @param {WorktreeRoots} roots The primary checkout and the worktree.
 */
export const seedLocalCorpus = ({ git, output }: SeedContext, roots: WorktreeRoots): void => {
  const ledger = openSeedLedger(roots.worktreeRoot);
  for (const entry of localCorpusOf(git, roots.mainRoot)) {
    const target = join(roots.worktreeRoot, entry.relative);
    if (!isOccupied(target)) {
      placeLocalEntry(entry, roots);
      if (entry.kind === 'copy') {
        recordSeeded(ledger, entry.relative, target);
      }
      output.stdout(`  + ${labelOf(entry)}`);
    }
  }
  adoptSettingsSeed(ledger, roots);
  closeSeedLedger(ledger);
};

interface KeptCopyArgs {
  readonly copyClass: LocalCopyClass;
  readonly entry: LocalEntry;
  readonly ledger: SeedLedger;
  readonly roots: WorktreeRoots;
}

const conflictNoteOf = (conflicts: number): string => {
  const unit = conflicts === 1 ? 'hunk' : 'hunks';
  return `it conflicts with the primary checkout in ${String(conflicts)} ${unit}`;
};

const SettingsTextMergeNote = ', as text, since the settings did not merge as JSON';

const mergeNoteOf = ({ copyClass, entry, ledger, roots }: KeptCopyArgs): string => {
  if (copyClass === LocalCopyClass.Unseeded) {
    return 'nothing was seeded to merge over';
  }
  const attempt = mergeLocalCopy({ ledger, relative: entry.relative, roots });
  switch (attempt.kind) {
    case 'merged': {
      const note =
        attempt.merge.conflicts === 0
          ? 'it merges cleanly into the primary checkout'
          : conflictNoteOf(attempt.merge.conflicts);
      return entry.relative === LocalSettingsPath && attempt.merge.method === 'text'
        ? `${note}${SettingsTextMergeNote}`
        : note;
    }
    case 'no-base':
      return 'no seeded base is kept for it, so it is compared by hand';
    case 'not-a-file':
      return 'not every side holds a plain file there, so it is compared by hand';
  }
};

const keptCopyLines = (args: KeptCopyArgs): string[] => [
  `  ! ${labelOf(args.entry)} (${args.copyClass})`,
  `      ${LocalCopyClassModels[args.copyClass].meaning}; ${mergeNoteOf(args)}`,
];

/**
 * Brings one entry of the primary's local corpus into the worktree, keeping a copy that holds an
 * edit and reporting it.
 *
 * Replacing such a copy would discard the only copy of that edit.
 *
 * @returns {string[]} The lines reporting the change, none where nothing changed.
 */
const syncLocalEntry = (entry: LocalEntry, roots: WorktreeRoots, ledger: SeedLedger): string[] => {
  const target = join(roots.worktreeRoot, entry.relative);
  if (!isOccupied(target)) {
    placeLocalEntry(entry, roots);
    if (entry.kind === 'copy') {
      recordSeeded(ledger, entry.relative, target);
    }
    return [`  + ${labelOf(entry)}`];
  }
  if (entry.kind === 'link') {
    return [];
  }
  const copyClass = classifyLocalCopy({ ledger, relative: entry.relative, roots });
  if (copyClass === LocalCopyClass.Level) {
    recordSeeded(ledger, entry.relative, target);
    return [];
  }
  if (LocalCopyClassModels[copyClass].kept) {
    return keptCopyLines({ copyClass, entry, ledger, roots });
  }
  rmSync(target, { force: true, recursive: true });
  placeLocalEntry(entry, roots);
  recordSeeded(ledger, entry.relative, target);
  return [`  ~ ${labelOf(entry)}`];
};

/**
 * Brings the worktree's settings copy level with the primary's.
 *
 * @returns {string[]} The lines reporting the change, none where nothing changed.
 */
const syncSettings = (roots: WorktreeRoots, ledger: SeedLedger): string[] => {
  const entry: LocalEntry = { kind: 'copy', relative: LocalSettingsPath };
  if (ledger.record[LocalSettingsPath] === undefined) {
    adoptSettingsSeed(ledger, roots);
    return [];
  }
  if (isOccupied(join(roots.mainRoot, LocalSettingsPath))) {
    return syncLocalEntry(entry, roots, ledger);
  }
  const copy = join(roots.worktreeRoot, LocalSettingsPath);
  if (!isOccupied(copy)) {
    forgetSeeded(ledger, LocalSettingsPath);
    return [];
  }
  const copyClass = classifyLocalCopy({ ledger, relative: LocalSettingsPath, roots });
  if (LocalCopyClassModels[copyClass].kept) {
    return keptCopyLines({ copyClass, entry, ledger, roots });
  }
  rmSync(copy, { force: true });
  forgetSeeded(ledger, LocalSettingsPath);
  return [`  - ${labelOf(entry)}`];
};

const staleLocalEntriesOf = (
  git: SeedContext['git'],
  { mainRoot, worktreeRoot }: WorktreeRoots,
  corpus: readonly LocalEntry[],
): LocalEntry[] => {
  const current = new Set(corpus.map(({ relative }) => relative));
  const orphans = markedPathsOf(worktreeRoot).filter(relative => !current.has(relative));
  const copies = orphans.filter(isInCopiedTree);
  const ignored = ignoredPathsOf(git, worktreeRoot, copies);
  const links = orphans.filter(relative => {
    const path = join(worktreeRoot, relative);
    return (
      !isInCopiedTree(relative) &&
      lstatSync(path).isSymbolicLink() &&
      readlinkSync(path) === join(mainRoot, relative)
    );
  });
  return [
    ...copies
      .filter(relative => isLocalFile(relative, path => ignored.has(path)))
      .map((relative): LocalEntry => ({ kind: 'copy', relative })),
    ...links.map((relative): LocalEntry => ({ kind: 'link', relative })),
  ];
};

/**
 * Defines the line `--sync-local` prints for a copy it kept because the worktree edited it, or
 * wrote it without a seed.
 */
export const KeptLocalLine = /^ {2}! /;

/**
 * Defines the line `--sync-local` prints for an entry it added, refreshed or removed.
 */
export const LocalChangeLine = /^ {2}[+~-] /;

const syncLocal = (context: SeedContext): void => {
  const { git, output } = context;
  const roots = resolveRoots(context);
  if (roots.worktreeRoot === roots.mainRoot) {
    output.stdout(`setup-worktree: in the primary worktree (${roots.mainRoot}); nothing to sync.`);
    return;
  }
  output.stdout(`setup-worktree: syncing the local corpus of ${roots.worktreeRoot}`);
  output.stdout(`  from ${roots.mainRoot}`);
  const ledger = openSeedLedger(roots.worktreeRoot);
  let changed = 0;
  let kept = 0;
  const report = (line: string): void => {
    if (KeptLocalLine.test(line)) {
      kept += 1;
    } else if (LocalChangeLine.test(line)) {
      changed += 1;
    }
    output.stdout(line);
  };
  const corpus = localCorpusOf(git, roots.mainRoot);
  for (const entry of corpus) {
    syncLocalEntry(entry, roots, ledger).forEach(report);
  }
  syncSettings(roots, ledger).forEach(report);
  for (const entry of staleLocalEntriesOf(git, roots, corpus)) {
    if (entry.kind === 'copy') {
      const copyClass = classifyLocalCopy({ ledger, relative: entry.relative, roots });
      if (LocalCopyClassModels[copyClass].kept) {
        keptCopyLines({ copyClass, entry, ledger, roots }).forEach(report);
        continue;
      }
    }
    rmSync(join(roots.worktreeRoot, entry.relative), { force: true, recursive: true });
    forgetSeeded(ledger, entry.relative);
    report(`  - ${labelOf(entry)}`);
  }
  closeSeedLedger(ledger);
  const keptNote = kept === 0 ? '' : `, and kept ${String(kept)} edited in this worktree`;
  output.stdout(
    changed === 0 && kept === 0
      ? 'setup-worktree: the local corpus is already in sync.'
      : `setup-worktree: synced ${String(changed)} local corpus entries${keptNote}.`,
  );
};

/**
 * Brings a worktree's local corpus level with the primary's, reporting a failure rather than
 * throwing it.
 *
 * @param {SeedContext} context The environment, the git runner and the output streams.
 *
 * @returns {boolean} Whether the sync completed.
 */
export const syncLocalCorpus = (context: SeedContext): boolean => {
  try {
    syncLocal(context);
    return true;
  } catch (error) {
    context.output.stderr('setup-worktree: syncing the local corpus failed');
    context.output.stderr(`  ${String(error)}`);
    return false;
  }
};

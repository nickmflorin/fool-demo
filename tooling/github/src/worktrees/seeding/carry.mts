import { lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';

import type { WorktreeRoots } from './context.mts';
import type { MergeAttempt } from './merge.mts';
import type { SeedLedger } from './seed-ledger.mts';

import { CommandError, git } from '../../git/runner.mts';

import {
  classifyLocalCopy,
  isCopiedLocalPath,
  LocalCopyClass,
  LocalCopyClassModels,
  LocalSettingsPath,
} from './classify.mts';
import { copyTree, isOccupied } from './copy.mts';
import { mergeBaseOf, mergeLocalCopy } from './merge.mts';
import { closeSeedLedger, forgetSeeded, openSeedLedger, recordSeeded } from './seed-ledger.mts';

const CarryRecordName = 'local-corpus-carry';

const EmptyDirectoryPrefix = 'local-corpus-empty-';

const NoCopyReason = 'the worktree holds no copy at that path';

const PathSegmentSeparator = /[\\/]/;

const UnmergedReasons = {
  'no-base': 'there is no seeded base to merge over, so the two versions are compared by hand',
  'not-a-file': 'not every side holds a plain file there, so the two versions are compared by hand',
} as const satisfies Record<Exclude<MergeAttempt['kind'], 'merged'>, string>;

export type CarryOutcome =
  | {
      readonly conflicts: number;
      readonly diff?: never;
      readonly kind: 'conflicted';
      /**
       * The path the merge with its conflicting hunks marked was written to.
       */
      readonly marked: string;
      readonly previous?: never;
      readonly reason?: never;
      /**
       * The merge, with its conflicting hunks marked.
       */
      readonly text: string;
    }
  | {
      readonly conflicts?: never;
      /**
       * The unified diff of how the primary's file changed.
       */
      readonly diff: string;
      readonly kind: 'carried';
      readonly marked?: never;
      /**
       * The path the primary's file was kept at as it stood before the carry, or null where the
       * primary held none.
       */
      readonly previous: null | string;
      readonly reason?: never;
      readonly text?: never;
    }
  | {
      readonly conflicts?: never;
      readonly diff?: never;
      readonly kind: 'refused';
      readonly marked?: never;
      readonly previous?: never;
      readonly reason: string;
      readonly text?: never;
    };

interface CarryArgs {
  readonly relative: string;
  readonly roots: WorktreeRoots;
}

interface OpenKeptCopyArgs extends CarryArgs {
  readonly unkeptNote: string;
}

type KeptCopyOpening =
  | {
      readonly copy: string;
      readonly copyClass: LocalCopyClass;
      readonly kind: 'opened';
      readonly ledger: SeedLedger;
      readonly original: string;
      readonly reason?: never;
      readonly records: string;
    }
  | {
      readonly copy?: never;
      readonly copyClass?: never;
      readonly kind: 'refused';
      readonly ledger?: never;
      readonly original?: never;
      readonly reason: string;
      readonly records?: never;
    };

const writeBeside = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

const isLocalCorpusEntry = (relative: string): boolean =>
  !isAbsolute(relative) &&
  !relative.split(PathSegmentSeparator).includes('..') &&
  (isCopiedLocalPath(relative) || relative === LocalSettingsPath);

const refusalOutsideCorpus = (
  relative: string,
): { readonly kind: 'refused'; readonly reason: string } => ({
  kind: 'refused',
  reason: `${relative} is not a local corpus entry`,
});

/**
 * Reads how a file changed, as `git diff --no-index` prints it, which exits 1 where the two differ.
 */
const diffOf = (before: string, after: string): string => {
  try {
    return git(['diff', '--no-index', '--', before, after], { cwd: dirname(after) });
  } catch (error) {
    /* istanbul ignore next -- a `git diff --no-index` that fails rather than reporting a
       difference, which a spec cannot provoke without breaking git itself. Remove this when the
       git runner is injected. */
    if (!(error instanceof CommandError) || error.status !== 1) {
      throw error;
    }
    return error.stdout;
  }
};

const withAbsentStandIn = <T,>(present: string, run: (standIn: string) => T): T => {
  if (!lstatSync(present).isDirectory()) {
    return run(devNull);
  }
  const empty = mkdtempSync(join(tmpdir(), EmptyDirectoryPrefix));
  try {
    return run(empty);
  } finally {
    rmSync(empty, { force: true, recursive: true });
  }
};

const openKeptCopy = ({ relative, roots, unkeptNote }: OpenKeptCopyArgs): KeptCopyOpening => {
  if (!isLocalCorpusEntry(relative)) {
    return refusalOutsideCorpus(relative);
  }
  const ledger = openSeedLedger(roots.worktreeRoot);
  if (ledger.location === null) {
    return { kind: 'refused', reason: 'the worktree is no git checkout, so it keeps no ledger' };
  }
  const copy = join(roots.worktreeRoot, relative);
  if (!isOccupied(copy)) {
    return { kind: 'refused', reason: NoCopyReason };
  }
  const copyClass = classifyLocalCopy({ ledger, relative, roots });
  if (!LocalCopyClassModels[copyClass].kept) {
    return { kind: 'refused', reason: `the copy is ${copyClass}, ${unkeptNote}` };
  }
  return {
    copy,
    copyClass,
    kind: 'opened',
    ledger,
    original: join(roots.mainRoot, relative),
    records: join(dirname(ledger.location.basePath), CarryRecordName),
  };
};

const reseedFromPrimary = (ledger: SeedLedger, relative: string, roots: WorktreeRoots): void => {
  const copy = join(roots.worktreeRoot, relative);
  const original = join(roots.mainRoot, relative);
  rmSync(copy, { force: true, recursive: true });
  if (isOccupied(original)) {
    copyTree(original, copy);
    recordSeeded(ledger, relative, copy);
  } else {
    forgetSeeded(ledger, relative);
  }
  closeSeedLedger(ledger);
};

/**
 * Carries a worktree's copy of a local entry into the primary checkout, the one writer of the local
 * corpus, and re-seeds the copy from the result.
 */
export const carryLocalCopy = ({ relative, roots }: CarryArgs): CarryOutcome => {
  const kept = openKeptCopy({ relative, roots, unkeptNote: 'so it holds nothing to carry' });
  if (kept.kind === 'refused') {
    return kept;
  }
  if (kept.copyClass === LocalCopyClass.Unseeded && !isOccupied(kept.original)) {
    mkdirSync(dirname(kept.original), { recursive: true });
    copyTree(kept.copy, kept.original);
    recordSeeded(kept.ledger, relative, kept.copy);
    closeSeedLedger(kept.ledger);
    const diff = withAbsentStandIn(kept.original, absent => diffOf(absent, kept.original));
    return { diff, kind: 'carried', previous: null };
  }
  const attempt = mergeLocalCopy({ ledger: kept.ledger, relative, roots });
  if (attempt.kind !== 'merged') {
    return { kind: 'refused', reason: UnmergedReasons[attempt.kind] };
  }
  if (attempt.merge.conflicts > 0) {
    const marked = join(kept.records, 'conflicts', relative);
    writeBeside(marked, attempt.merge.text);
    return {
      conflicts: attempt.merge.conflicts,
      kind: 'conflicted',
      marked,
      text: attempt.merge.text,
    };
  }
  const previous = join(kept.records, 'previous', relative);
  rmSync(previous, { force: true, recursive: true });
  mkdirSync(dirname(previous), { recursive: true });
  copyTree(kept.original, previous);
  writeFileSync(kept.original, attempt.merge.text);
  reseedFromPrimary(kept.ledger, relative, roots);
  return { diff: diffOf(previous, kept.original), kind: 'carried', previous };
};

/**
 * Defines one difference a view of a copy shows, under a heading saying which two versions it
 * compares.
 */
interface CopyDifference {
  readonly diff: string;
  readonly heading: string;
}

export interface LocalCopyView {
  readonly copyClass: LocalCopyClass;
  readonly differences: readonly CopyDifference[];
}

export type ShowOutcome =
  | { readonly kind: 'refused'; readonly reason: string; readonly view?: never }
  | { readonly kind: 'shown'; readonly reason?: never; readonly view: LocalCopyView };

/**
 * Shows how a worktree's copy of a local entry, what was seeded and the primary's file differ, so a
 * session in the primary checkout explains the copy without reading into the worktree.
 */
export const showLocalCopy = ({ relative, roots }: CarryArgs): ShowOutcome => {
  if (!isLocalCorpusEntry(relative)) {
    return refusalOutsideCorpus(relative);
  }
  const copy = join(roots.worktreeRoot, relative);
  if (!isOccupied(copy)) {
    return { kind: 'refused', reason: NoCopyReason };
  }
  const ledger = openSeedLedger(roots.worktreeRoot);
  const original = join(roots.mainRoot, relative);
  const base = mergeBaseOf({ ledger, relative, roots });
  const differencesFrom = (primary: string): CopyDifference[] =>
    base === null
      ? [{ diff: diffOf(primary, copy), heading: 'from the primary checkout to the worktree' }]
      : [
          { diff: diffOf(base, copy), heading: 'what the worktree changed since the seed' },
          { diff: diffOf(base, primary), heading: 'what the primary changed since the seed' },
        ];
  const differences = isOccupied(original)
    ? differencesFrom(original)
    : withAbsentStandIn(copy, differencesFrom);
  return {
    kind: 'shown',
    view: { copyClass: classifyLocalCopy({ ledger, relative, roots }), differences },
  };
};

export type DiscardOutcome =
  | {
      /**
       * The path the discarded copy was kept at, beside the ledger.
       */
      readonly kept: string;
      readonly kind: 'discarded';
      readonly reason?: never;
    }
  | { readonly kept?: never; readonly kind: 'refused'; readonly reason: string };

/**
 * Discards a worktree's copy of a local entry, replacing it with the primary's file and re-seeding
 * it, or removing it where the primary holds none.
 *
 * The discarded copy is kept beside the ledger, so a discard made in error loses nothing until the
 * worktree is removed.
 */
export const discardLocalCopy = ({ relative, roots }: CarryArgs): DiscardOutcome => {
  const kept = openKeptCopy({ relative, roots, unkeptNote: 'which the sync replaces itself' });
  if (kept.kind === 'refused') {
    return kept;
  }
  const discarded = join(kept.records, 'discarded', relative);
  rmSync(discarded, { force: true, recursive: true });
  mkdirSync(dirname(discarded), { recursive: true });
  copyTree(kept.copy, discarded);
  reseedFromPrimary(kept.ledger, relative, roots);
  return { kept: discarded, kind: 'discarded' };
};

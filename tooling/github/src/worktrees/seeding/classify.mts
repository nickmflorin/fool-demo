import { join, sep } from 'node:path';

import type { WorktreeRoots } from './context.mts';
import type { SeedLedger } from './seed-ledger.mts';

import { hasLocalMarker } from '../../../../lib/src/local-files.mts';

import { isOccupied } from './copy.mts';
import { contentsOf, isAsSeeded } from './seed-ledger.mts';

/**
 * Defines the path of the local permission allowlist. A worktree takes it as a copy rather than a
 * link, because a worktree's session settings are its own.
 */
export const LocalSettingsPath = join('.claude', 'settings.local.json');

const DerivedLocalTrees = [join('.claude', 'rules'), join('.github', 'instructions')];

/**
 * Defines the trees whose local entries a worktree takes as copies rather than links: the rule
 * trees, because Claude Code loads a rule only where its link resolves inside the project, and the
 * mirrors, because a worktree's own `yarn rules:build` rewrites them.
 */
const CopiedLocalTrees = [join('.rule-library'), ...DerivedLocalTrees];

const isUnder = (relative: string, trees: readonly string[]): boolean =>
  trees.some(tree => relative.startsWith(`${tree}${sep}`));

export const isInCopiedTree = (relative: string): boolean => isUnder(relative, CopiedLocalTrees);

/**
 * Reports whether a checkout-relative path is a copied local entry, or sits inside one: a marked
 * path in a tree a worktree takes copies of.
 */
export const isCopiedLocalPath = (relative: string): boolean =>
  isInCopiedTree(relative) && hasLocalMarker(relative);

/**
 * Defines the class of a worktree's copy of a local entry, decided from the copy, the seed ledger's
 * record of what was seeded, and the primary's file.
 */
export const LocalCopyClass = Object.freeze({
  Conflict: 'conflict',
  Derived: 'derived',
  Edited: 'edited',
  Level: 'level',
  Stale: 'stale',
  Unseeded: 'unseeded',
} as const);

export type LocalCopyClass = (typeof LocalCopyClass)[keyof typeof LocalCopyClass];

interface LocalCopyClassModel {
  /**
   * Whether the copy holds something nothing else does, so a sync keeps it and a removal refuses
   * the worktree over it.
   */
  readonly kept: boolean;
  readonly meaning: string;
}

export const LocalCopyClassModels: Readonly<Record<LocalCopyClass, LocalCopyClassModel>> = {
  [LocalCopyClass.Conflict]: {
    kept: true,
    meaning: 'edited in this worktree, and the primary checkout moved on too',
  },
  [LocalCopyClass.Derived]: {
    kept: false,
    meaning: 'generated from a library rule, so rebuilt from it',
  },
  [LocalCopyClass.Edited]: {
    kept: true,
    meaning: 'edited in this worktree, and the primary checkout is as it was seeded',
  },
  [LocalCopyClass.Level]: { kept: false, meaning: 'equal to the primary checkout' },
  [LocalCopyClass.Stale]: {
    kept: false,
    meaning: 'as seeded, and the primary checkout moved on',
  },
  [LocalCopyClass.Unseeded]: {
    kept: true,
    meaning: 'written in this worktree with no seed recorded',
  },
};

interface LocalCopyArgs {
  readonly ledger: SeedLedger;
  readonly relative: string;
  readonly roots: WorktreeRoots;
}

/**
 * Classifies a worktree's copy of a local entry.
 *
 * A primary that no longer holds the entry has moved on from the seed as surely as one that changed
 * it, so an edited copy of a removed entry is a conflict.
 */
export const classifyLocalCopy = ({ ledger, relative, roots }: LocalCopyArgs): LocalCopyClass => {
  const copy = join(roots.worktreeRoot, relative);
  const original = join(roots.mainRoot, relative);
  const primaryHolds = isOccupied(original);
  if (primaryHolds && contentsOf(original) === contentsOf(copy)) {
    return LocalCopyClass.Level;
  }
  if (primaryHolds && isUnder(relative, DerivedLocalTrees)) {
    return LocalCopyClass.Derived;
  }
  if (ledger.record[relative] === undefined) {
    return LocalCopyClass.Unseeded;
  }
  if (isAsSeeded(ledger, relative, copy)) {
    return LocalCopyClass.Stale;
  }
  return primaryHolds && isAsSeeded(ledger, relative, original)
    ? LocalCopyClass.Edited
    : LocalCopyClass.Conflict;
};

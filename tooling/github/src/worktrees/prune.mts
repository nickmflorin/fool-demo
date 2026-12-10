import { ManagedWorktreesPrefix } from '@tooling/monorepo/config/paths';

import type { Classified } from './list.mts';

import { git } from '../git/index.mts';

import { classifiedWorktrees } from './list.mts';
import { removalVerdict, removeWorktree } from './removal.mts';

/**
 * Defines what a prune pass does with the merged worktrees it finds.
 */
export const PruneMode = {
  Remove: 'remove',
  RemoveDiscardingIgnored: 'remove-discarding-ignored',
  Report: 'report',
} as const;

export type PruneMode = (typeof PruneMode)[keyof typeof PruneMode];

const PruneModes = {
  remove: { discardsIgnored: false, removes: true },
  'remove-discarding-ignored': { discardsIgnored: true, removes: true },
  report: { discardsIgnored: false, removes: false },
} as const satisfies Record<PruneMode, { discardsIgnored: boolean; removes: boolean }>;

export interface PruneWorktreesOptions {
  /**
   * Whether the pass only reports the merged worktrees, removes them, or removes them over ignored
   * files nothing would restore, short of content it cannot safely discard, reporting what each
   * removal discarded.
   */
  readonly mode: PruneMode;
  /**
   * The description of the session occupying the worktree at a path, or null when none is.
   */
  readonly occupantOf: (path: string) => null | string;
  /**
   * A callback invoked with each line of the report, which the command run by hand sends to the
   * console.
   */
  readonly print: (line: string) => void;
}

/**
 * Classifies every worktree of the clone, having first dropped the remote-tracking refs whose
 * branch is gone from the remote.
 *
 * Git reports `[gone]` only once `refs/remotes/origin/<branch>` has itself been deleted, and
 * `fetch.prune` is off unless someone turns it on, so a clone that has only ever run a plain
 * `git fetch` reads every merged branch as level with an upstream the remote no longer has.
 * Classifying therefore contacts the remote.
 */
/* istanbul ignore next -- contacts the remote, which the suite never does; the classification it
   returns is `classifiedWorktrees`, covered directly. Remove this when the git calls are
   injected. */
const classifyAfterRemotePrune = (): Classified[] => {
  git(['remote', 'prune', 'origin'], { cwd: process.cwd() });
  const classified = classifiedWorktrees(process.cwd());
  if (classified === null) {
    throw new Error('git could not list the worktrees or the local branches of this clone.');
  }
  return classified;
};

/* istanbul ignore next -- output for the command run by hand; what it prints is `classify`'s
   verdicts, covered directly. Remove this when the git calls are injected. */
const report = (entries: Classified[], label: string, print: (line: string) => void): void => {
  for (const entry of entries) {
    print(`  ${label.padEnd(6)}  ${entry.branch ?? '(detached)'} — ${entry.reason}`);
  }
};

/**
 * Orders worktrees for removal, the deepest path first.
 *
 * A worktree can sit inside another, and the outer one is refused while the inner checkout stands,
 * so removing the inner one first lets one pass clear both.
 */
export const removalOrderOf = (entries: readonly Classified[]): Classified[] =>
  entries.toSorted((first, second) => second.path.split('/').length - first.path.split('/').length);

/**
 * Reports the worktrees under `.claude/worktrees/` whose branch has already merged, and removes
 * them when the process was started with `--remove`.
 *
 * Nothing else removes a finished worktree. One outlives the branch it was made for, and
 * `git worktree prune` drops only the administrative entry of a directory somebody has already
 * deleted by hand, so a working clone accumulates full checkouts until someone clears them.
 */
/* istanbul ignore next -- the CLI shell: it reads the real repository, contacts the remote and
   removes worktrees, none of which the suite does, and every decision it prints is one of the
   exported functions above, covered directly. Remove this when the git calls are injected. */
export const pruneWorktrees = ({ mode, occupantOf, print }: PruneWorktreesOptions): void => {
  const { discardsIgnored, removes } = PruneModes[mode];
  const classified = classifyAfterRemotePrune();
  const merged = classified.filter(entry => entry.verdict === 'merged');
  const kept = classified.filter(entry => entry.verdict === 'keep');

  print(`${merged.length + kept.length} worktrees under ${ManagedWorktreesPrefix}\n`);
  report(kept, 'keep', print);
  report(merged, 'merged', print);

  if (!removes) {
    print(`\n${merged.length} can be removed. Re-run with --remove to remove them.`);
    return;
  }

  let refusedCount = 0;
  for (const entry of removalOrderOf(merged)) {
    const verdict = removalVerdict(entry.path, occupantOf, { discardIgnored: discardsIgnored });
    if (verdict.objection !== undefined) {
      refusedCount += 1;
      print(`\nrefused ${entry.path}\n  ${verdict.objection}`);
      continue;
    }
    const result = removeWorktree(entry.path);
    if (result.ok) {
      const discardedLine =
        verdict.discarded.length > 0 ? `\n  discarded: ${verdict.discarded.join(', ')}` : '';
      print(`\nremoved ${entry.path}${discardedLine}`);
    } else {
      refusedCount += 1;
      print(`\nrefused ${entry.path}\n  ${result.detail}`);
    }
  }

  if (refusedCount > 0) {
    print(`\n${refusedCount} refused; the reason for each is printed above.`);
  }
};

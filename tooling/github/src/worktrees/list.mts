import { ManagedWorktreesPrefix } from '../../../monorepo/src/config/worktrees.mts';
import { gitOrNull } from '../git/runner.mts';

/**
 * Defines the tracking state git reports for a branch whose upstream has been deleted.
 *
 * This repository squash-merges, which rewrites a branch's commits, so a merged branch is never an
 * ancestor of main and `git branch --merged` never names it. The deletion of the remote branch is
 * the only signal a squash merge leaves behind, and git reports it as this value.
 */
const GoneUpstream = '[gone]';

const BranchStateArgs = [
  'for-each-ref',
  '--format=%(refname:short)|%(upstream:short)|%(upstream:track)',
  'refs/heads/',
] as const;

interface Worktree {
  readonly branch: null | string;
  readonly path: string;
}

type Verdict = 'keep' | 'main' | 'merged';

interface Decision {
  readonly reason: string;
  readonly verdict: Verdict;
}

/**
 * Defines a worktree together with the verdict a prune pass reaches on it.
 */
export interface Classified extends Decision, Worktree {}

/**
 * Parses `git worktree list --porcelain` into one entry per worktree, newest last.
 *
 * A detached worktree carries no `branch` line at all, so its branch is null.
 */
export const parseWorktrees = (porcelain: string): Worktree[] => {
  const entries: { branch: null | string; path: string }[] = [];
  for (const line of porcelain.split('\n')) {
    if (line.startsWith('worktree ')) {
      entries.push({ branch: null, path: line.slice('worktree '.length).trim() });
    } else if (line.startsWith('branch ')) {
      const entry = entries.at(-1);
      if (entry !== undefined) {
        entry.branch = line
          .slice('branch '.length)
          .trim()
          .replace(/^refs\/heads\//, '');
      }
    }
  }
  return entries;
};

/**
 * Describes one local branch's upstream and tracking state, as `git for-each-ref` reports them.
 */
export interface BranchState {
  readonly track: string;
  readonly upstream: string;
}

/**
 * Parses `<branch>|<upstream>|<track>` lines from `git for-each-ref` into a map keyed by branch.
 *
 * Both fields are read because git leaves the track empty for a branch with no upstream and for a
 * branch level with the one it has, so the upstream field is the only thing separating an unpushed
 * branch from a pushed one.
 */
export const parseBranchStates = (output: string): Map<string, BranchState> => {
  const states = new Map<string, BranchState>();
  for (const line of output.split('\n')) {
    const fields = line.split('|');
    const branch = fields.at(0);
    const upstream = fields.at(1);
    const track = fields.at(2);
    if (branch !== undefined && upstream !== undefined && track !== undefined) {
      states.set(branch, { track: track.trim(), upstream: upstream.trim() });
    }
  }
  return states;
};

/**
 * Decides what a pass does with a worktree, from its branch and that branch's tracking state.
 *
 * A branch absent from the map is kept rather than read as unpushed. Every local branch appears in
 * the ref listing, so an absence means the branch moved between the two git calls, and saying that
 * is more useful than picking either answer.
 */
export const classifyBranch = (
  branch: null | string,
  states: Map<string, BranchState>,
): Decision => {
  if (branch === null) {
    return { reason: 'it is detached, so no branch says whether it is finished', verdict: 'keep' };
  }
  const state = states.get(branch);
  if (state === undefined) {
    return { reason: 'its branch is missing from the local refs', verdict: 'keep' };
  }
  if (state.upstream === '') {
    return { reason: 'it has no upstream, so its commits are unpushed', verdict: 'keep' };
  }
  if (state.track === GoneUpstream) {
    return { reason: `its upstream branch ${state.upstream} was deleted`, verdict: 'merged' };
  }
  if (state.track === '') {
    return { reason: `it is level with its upstream, ${state.upstream}`, verdict: 'keep' };
  }
  return { reason: `it still tracks ${state.upstream}, ${state.track}`, verdict: 'keep' };
};

/**
 * Classifies every worktree, holding the original checkout out of the candidates.
 *
 * The original checkout is recognized by sitting outside the managed directory rather than by its
 * position in the listing, so a reordered listing never puts it at risk.
 */
export const classify = (worktrees: Worktree[], states: Map<string, BranchState>): Classified[] =>
  worktrees.map(worktree =>
    worktree.path.includes(ManagedWorktreesPrefix)
      ? { ...worktree, ...classifyBranch(worktree.branch, states) }
      : { ...worktree, reason: 'it is the original checkout', verdict: 'main' },
  );

/**
 * Lists every worktree of a clone with the verdict a prune pass reaches on it.
 *
 * The verdicts read the local refs as they stand, so a branch whose upstream was deleted reads as
 * merged only once `git remote prune` or `git fetch --prune` has dropped its remote-tracking ref.
 *
 * @param {string} root A directory inside any checkout of the clone.
 *
 * @returns {Classified[] | null}
 *   Each worktree, the original checkout included, in the listing's order, or null where git cannot
 *   list the worktrees or the local branches.
 */
export const classifiedWorktrees = (root: string): Classified[] | null => {
  const porcelain = gitOrNull(['worktree', 'list', '--porcelain'], { cwd: root });
  const refs = gitOrNull(BranchStateArgs, { cwd: root });
  return porcelain === null || refs === null
    ? null
    : classify(parseWorktrees(porcelain), parseBranchStates(refs));
};

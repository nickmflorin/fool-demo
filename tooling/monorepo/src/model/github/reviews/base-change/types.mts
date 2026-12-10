import type { Result } from '@tooling/lib/errors';

import type {
  ReviewBaseChangeDeltaKind,
  ReviewBaseChangeStage,
  ReviewBaseChangeVerdict,
} from './constants.mts';
import type { MergeBaseOptions, RevisionRange } from '../../../rebase/types.mts';

/**
 * Defines the two commits an ancestry check compares.
 */
export interface CommitAncestryOptions {
  readonly ancestor: string;
  readonly descendant: string;
}

/**
 * Defines a change as the commits a head carries past its base.
 */
export interface ChangeSpan {
  readonly base: string;
  readonly head: string;
}

/**
 * Defines the two changes an interdiff compares.
 */
export interface InterdiffOptions {
  /**
   * The change as it stands now.
   */
  readonly after: ChangeSpan;
  /**
   * The change as the review pinned it.
   */
  readonly before: ChangeSpan;
}

/**
 * Defines what reading an interdiff finds: the paths whose patch differs between the two changes,
 * or that the two could not be paired.
 */
export type InterdiffRead =
  | { readonly paired: false; readonly paths?: never }
  | { readonly paired: true; readonly paths: readonly string[] };

/**
 * Defines the git a {@link ReviewBaseChange} asks.
 */
export interface IReviewBaseChangeGit<E extends Error = Error> {
  /**
   * Lists the paths that differ between the range's two commits.
   */
  getChangedPaths(range: RevisionRange): Result<readonly string[], E>;
  /**
   * Resolves a ref to the commit it names.
   */
  getCommitId(ref: string): Result<string, E>;
  /**
   * Reads which files' patches differ between two versions of one change.
   */
  getInterdiff(options: InterdiffOptions): Result<InterdiffRead, E>;
  /**
   * Finds the merge base of a head with its base.
   */
  getMergeBase(options: MergeBaseOptions): Result<string, E>;
  /**
   * Checks whether one commit is an ancestor of another.
   */
  isAncestor(options: CommitAncestryOptions): Result<boolean, E>;
}

/**
 * Defines what a {@link ReviewBaseChange} decides from: the pull request as the review pinned it,
 * as it stands now, and how far the review has got.
 */
export interface ReviewBaseChangeInputs {
  /**
   * The branch the pull request merges into.
   */
  readonly base: string;
  /**
   * The files the review reads.
   */
  readonly files: readonly string[];
  readonly git: IReviewBaseChangeGit;
  /**
   * The pull request's head as it stands now.
   */
  readonly head: string;
  /**
   * The readers the review has launched.
   */
  readonly launched: number;
  /**
   * The merge base the review pinned.
   */
  readonly pinnedBase: string;
  /**
   * The base branch's tip when the review pinned it.
   *
   * It is pinned beside the merge base because a base that only gains commits leaves the merge
   * base where it was.
   */
  readonly pinnedBaseTip: string;
  /**
   * The head the review pinned.
   */
  readonly pinnedHead: string;
  /**
   * The readers that have reported.
   */
  readonly reported: number;
}

/**
 * Defines what a running review does about a moved head or base, with the facts that decided it.
 */
export interface ReviewBaseChangeDecision {
  /**
   * The reviewed files the base's movement changed.
   */
  readonly baseOverlap: readonly string[];
  /**
   * The base branch's tip now.
   */
  readonly baseTip: string;
  /**
   * The files the delta changes.
   */
  readonly delta: readonly string[];
  /**
   * The delta's files that the review reads.
   */
  readonly deltaInReview: readonly string[];
  readonly deltaKind: ReviewBaseChangeDeltaKind;
  /**
   * The merge base of the head with the base now.
   */
  readonly newBase: string;
  /**
   * The git range the delta is read over, or `null` where there is nothing to read.
   */
  readonly range: null | string;
  /**
   * The sentence explaining the verdict.
   */
  readonly reason: string;
  /**
   * The reviewed files whose comment anchors move to the new head.
   */
  readonly remap: readonly string[];
  /**
   * The head's history was rewritten rather than only extended.
   */
  readonly rewritten: boolean;
  readonly stage: ReviewBaseChangeStage;
  readonly verdict: ReviewBaseChangeVerdict;
}

/**
 * Defines the change between the pinned head and the new head, by how it was formed.
 */
export type ReviewDelta =
  | {
      readonly kind: typeof ReviewBaseChangeDeltaKind.Commits;
      readonly paths: readonly string[];
      readonly range: string;
      readonly unformed?: never;
    }
  | {
      readonly kind: typeof ReviewBaseChangeDeltaKind.Interdiff;
      readonly paths: readonly string[];
      readonly range: null | string;
      readonly unformed?: never;
    }
  | {
      readonly kind: typeof ReviewBaseChangeDeltaKind.Whole;
      readonly paths: readonly string[];
      readonly range: string;
      readonly unformed: string;
    };

/**
 * Defines a {@link ReviewDelta} formed from the history, which names only the files to read again.
 */
export type ReadReviewDelta = Exclude<
  ReviewDelta,
  { readonly kind: typeof ReviewBaseChangeDeltaKind.Whole }
>;

/**
 * Defines the verdict a moved head or base leads to, with the sentence explaining it.
 */
export type ReviewBaseChangeChoice = Pick<ReviewBaseChangeDecision, 'reason' | 'verdict'>;

/**
 * Defines what a delta counting every reviewed file as changed is formed from.
 */
export interface WholeDeltaOptions {
  /**
   * The merge base of the head with the base now.
   */
  readonly newBase: string;
  /**
   * The reason no interdiff could be formed.
   */
  readonly unformed: string;
}

/**
 * Defines where the base stands now: its tip, and the pull request's merge base with it.
 */
export interface BaseTips {
  /**
   * The base branch's tip now.
   */
  readonly baseTip: string;
  /**
   * The merge base of the head with the base now.
   */
  readonly newBase: string;
}

/**
 * Defines what changed between the pinned head and a head that moved, before a verdict is chosen.
 */
export interface MovedHeadFacts extends BaseTips {
  readonly delta: ReviewDelta;
  /**
   * The reviewed files whose comment anchors move to the new head.
   */
  readonly remap: readonly string[];
  /**
   * The head's history was rewritten rather than only extended.
   */
  readonly rewritten: boolean;
}

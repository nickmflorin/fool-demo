import { ReviewReader } from '../../../../config/review-selection.mts';

/**
 * Defines the review modes an invocation may ask for, before the pull request's authorship
 * settles the mode the review runs in.
 */
export const ReviewModeRequest = Object.freeze({
  Authorship: 'authorship',
  Peer: 'peer',
  Self: 'self',
  Takeover: 'takeover',
} as const);

export type ReviewModeRequest = (typeof ReviewModeRequest)[keyof typeof ReviewModeRequest];

/**
 * Defines the kinds of review round a pull request's pinned head can be due.
 */
export const ReviewRoundKind = Object.freeze({
  First: 'first',
  FollowUp: 'follow-up',
  /**
   * A round after the history the last review read was rewritten, which reads the interdiff.
   */
  Rewritten: 'rewritten',
  /**
   * A rewritten round whose interdiff could not be formed, so the whole pull request is read.
   */
  Unformed: 'unformed',
} as const);

export type ReviewRoundKind = (typeof ReviewRoundKind)[keyof typeof ReviewRoundKind];

/**
 * Defines the reasons a review's preparation stops before any reader is dispatched.
 */
export const ReviewPreparationStopKind = Object.freeze({
  /**
   * A stop for a same-repository round that changes the source of the classifier or the bundler.
   */
  BundlerChanged: 'bundler-changed',
  CorpusExcess: 'corpus-excess',
  /**
   * A stop for a head that moved between GitHub's report of it and its fetch.
   */
  HeadMoved: 'head-moved',
  /**
   * A stop for a session that runs in the worktree of the pull request's branch while another live
   * session writes to that branch.
   */
  InBranchWorktree: 'in-branch-worktree',
  /**
   * A stop for a round in which no check that is on has a file to read.
   */
  NothingReviewable: 'nothing-reviewable',
  /**
   * A stop for a round in which a rebase alone changed no file's patch.
   */
  RebaseOnly: 'rebase-only',
  /**
   * A stop for an origin remote that names no GitHub repository.
   */
  UnresolvedRepository: 'unresolved-repository',
  UnresolvedSettings: 'unresolved-settings',
} as const);

export type ReviewPreparationStopKind =
  (typeof ReviewPreparationStopKind)[keyof typeof ReviewPreparationStopKind];

/**
 * Defines the kinds of decision a review's preparation records, each reported on a line of its
 * own.
 */
export const ReviewPreparationDecisionKind = Object.freeze({
  Checks: 'checks',
  Claim: 'claim',
  Config: 'config',
  Conflict: 'conflict',
  Corpus: 'corpus',
  Draft: 'draft',
  Fork: 'fork',
  Mode: 'mode',
  PendingReview: 'pending-review',
  Pins: 'pins',
  Repository: 'repository',
  Round: 'round',
  Session: 'session',
  SessionNotice: 'session-notice',
} as const);

export type ReviewPreparationDecisionKind =
  (typeof ReviewPreparationDecisionKind)[keyof typeof ReviewPreparationDecisionKind];

/**
 * Defines how a review's preparation, or either half of it, ends.
 */
export const ReviewPreparationOutcomeKind = Object.freeze({
  Ready: 'ready',
  Stopped: 'stopped',
} as const);

export type ReviewPreparationOutcomeKind =
  (typeof ReviewPreparationOutcomeKind)[keyof typeof ReviewPreparationOutcomeKind];

/**
 * Defines the kinds of slice reader, each by the changed files its prompt names.
 */
export const ReviewSliceKind = Object.freeze({
  Code: 'code',
  Tests: 'tests',
} as const);

export type ReviewSliceKind = (typeof ReviewSliceKind)[keyof typeof ReviewSliceKind];

/**
 * Defines the prefix that names a branch as the origin remote holds it.
 */
export const ReviewOriginPrefix = 'origin/';

/**
 * Defines the prefix of the local ref a pull request's fetched head is pinned to.
 */
export const ReviewHeadRefPrefix = 'refs/review/';

/**
 * Defines the states of a pull request review as GitHub's GraphQL API reports them, in the
 * spellings GitHub owns.
 */
export const ReviewViewerReviewState = Object.freeze({
  Approved: 'APPROVED',
  ChangesRequested: 'CHANGES_REQUESTED',
  Commented: 'COMMENTED',
  Dismissed: 'DISMISSED',
  Pending: 'PENDING',
} as const);

export type ReviewViewerReviewState =
  (typeof ReviewViewerReviewState)[keyof typeof ReviewViewerReviewState];

/**
 * Defines the merge states GitHub reports for a pull request against its base, in the spellings of
 * GitHub's REST `mergeable_state`, which GitHub owns.
 */
export const ReviewMergeState = Object.freeze({
  Behind: 'behind',
  Blocked: 'blocked',
  Clean: 'clean',
  /**
   * The state GitHub reports for a pull request that conflicts with its base.
   */
  Dirty: 'dirty',
  Draft: 'draft',
  HasHooks: 'has_hooks',
  Unknown: 'unknown',
  Unstable: 'unstable',
} as const);

export type ReviewMergeState = (typeof ReviewMergeState)[keyof typeof ReviewMergeState];

/**
 * Defines the suffix GitHub gives the login of a bot account.
 */
export const BotLoginSuffix = '[bot]';

/**
 * Defines the prefixes of the label a reviewer puts on a pull request while reviewing it, each
 * followed by the reviewer's login.
 */
export const ReviewingChipPrefixes = Object.freeze([
  'actively reviewing: ',
  'reviewing: ',
] as const);

/**
 * Defines the ways pinning a pull request's head can end.
 */
export const ReviewPinsReadKind = Object.freeze({
  Moved: 'moved',
  Pinned: 'pinned',
} as const);

export type ReviewPinsReadKind = (typeof ReviewPinsReadKind)[keyof typeof ReviewPinsReadKind];

/**
 * Defines the clause a round's line ends on where no interdiff could be formed.
 */
export const ReviewUnformedRoundText = 'the whole pull request is reviewed as a first round';

/**
 * Defines the text a reader's prompt shows for an empty list.
 */
export const ReviewPromptEmptyListText = 'none';

/**
 * Defines the text a reader's prompt shows where the invocation named no selection option.
 */
export const ReviewPromptDefaultOptionsText = 'defaults';

/**
 * Defines the roles a review's readers are dispatched in.
 */
export const ReviewReaderRole = Object.freeze({
  Lead: 'lead',
  Lens: 'lens',
  Slice: 'slice',
  Tests: 'tests',
} as const);

export type ReviewReaderRole = (typeof ReviewReaderRole)[keyof typeof ReviewReaderRole];

/**
 * Defines the directory, under a review's output directory, that each reader's corpora are written
 * to.
 */
export const ReviewReaderDirectories = Object.freeze({
  [ReviewReader.Main]: '.',
  [ReviewReader.Tests]: 'tests',
} as const satisfies Record<ReviewReader, string>);

/**
 * Defines the directory, under a review's output directory, that holds the rule library exported
 * from each head.
 */
export const ReviewHeadExportDirectory = 'head';

/**
 * Defines the name of the file a review's resolved rule selection is written to, under the review's
 * own directory whether it is prepared alone or in a run.
 */
export const ReviewSelectionFileName = 'selection.json';

/**
 * Defines the directory, under a run's output directory, that the corpora the run's pull requests
 * share are written to.
 */
export const ReviewRunDirectory = 'run';

/**
 * Defines the prefix of the directory, under a run's output directory, that each pull request's
 * review files are written to, followed there by the pull request's number.
 */
export const ReviewRunMemberDirectoryPrefix = 'review-';

/**
 * Defines the ways a run's preparation ends, by how many of its pull requests are left to review.
 */
export const ReviewRunKind = Object.freeze({
  /**
   * A run with one pull request left, whose review is prepared as a single review.
   */
  Alone: 'alone',
  /**
   * A run with no pull request left to review.
   */
  Empty: 'empty',
  /**
   * A run with two or more pull requests left, reviewed together over shared corpora.
   */
  Joined: 'joined',
  /**
   * A run with two or more pull requests left whose shared plan passed a ceiling, so it prepares
   * no shared readers and reports the stop.
   */
  JoinedStopped: 'joined-stopped',
} as const);

export type ReviewRunKind = (typeof ReviewRunKind)[keyof typeof ReviewRunKind];

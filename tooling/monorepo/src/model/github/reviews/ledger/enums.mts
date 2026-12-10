export { WriteState } from '../../../../config/pull-requests/ledger.mts';

/**
 * Defines how a round's review reaches GitHub.
 */
export const PostMode = Object.freeze({
  None: 'none',
  Pending: 'pending',
  Submit: 'submit',
} as const);

export type PostMode = (typeof PostMode)[keyof typeof PostMode];

/**
 * Defines the event a review is submitted with, in the vocabulary of GitHub's review API.
 */
export const ReviewEvent = Object.freeze({
  Approve: 'APPROVE',
  Comment: 'COMMENT',
  RequestChanges: 'REQUEST_CHANGES',
} as const);

export type ReviewEvent = (typeof ReviewEvent)[keyof typeof ReviewEvent];

/**
 * Defines how a review's live body stands against the bodies the ledger records as posted to it.
 */
export const ReviewBodyRecord = Object.freeze({
  Differs: 'differs',
  Matches: 'matches',
  Unrecorded: 'unrecorded',
} as const);

export type ReviewBodyRecord = (typeof ReviewBodyRecord)[keyof typeof ReviewBodyRecord];

/**
 * Defines the stage a pull request is at when a review round is planned for it.
 */
export const PullRequestState = Object.freeze({
  Closed: 'closed',
  Draft: 'draft',
  Merged: 'merged',
  Open: 'open',
} as const);

export type PullRequestState = (typeof PullRequestState)[keyof typeof PullRequestState];

/**
 * Defines the kind of review a round runs.
 */
export const RoundMode = Object.freeze({
  Draft: 'draft',
  Peer: 'peer',
  Self: 'self',
} as const);

export type RoundMode = (typeof RoundMode)[keyof typeof RoundMode];

/**
 * Defines the stage of its lifecycle a review round has reached.
 */
export const RoundState = Object.freeze({
  Closed: 'closed',
  Forming: 'forming',
  HeldLocal: 'held-local',
  Pending: 'pending',
  Submitted: 'submitted',
  Superseded: 'superseded',
} as const);

export type RoundState = (typeof RoundState)[keyof typeof RoundState];

/**
 * Defines why a pending item is held back from GitHub.
 */
export const WithholdReason = Object.freeze({
  ApprovalStands: 'approval-stands',
  /**
   * A pull request closed without being merged.
   */
  Closed: 'closed',
  Merged: 'merged',
  NotReady: 'not-ready',
  OwnNotesStand: 'own-notes-stand',
} as const);

export type WithholdReason = (typeof WithholdReason)[keyof typeof WithholdReason];

/**
 * Defines the reasons an item is closed as dropped that name nothing beside the reason.
 */
export const UnnamedDropReason = Object.freeze({
  AnchorGone: 'anchor-gone',
  Declined: 'declined',
  DeletedOnGithub: 'deleted-on-github',
  Superseded: 'superseded',
} as const);

export type UnnamedDropReason = (typeof UnnamedDropReason)[keyof typeof UnnamedDropReason];

/**
 * Defines why an item was closed as dropped.
 */
export const DropReason = Object.freeze({
  ...UnnamedDropReason,
  /**
   * A correctness finding that contradicts a rule or lens finding and carries no failing input,
   * which by product decision is closed naming the finding that overruled it.
   */
  Overruled: 'overruled',
} as const);

export type DropReason = (typeof DropReason)[keyof typeof DropReason];

/**
 * Defines a discrepancy that reconciling a ledger against GitHub can find.
 */
export const ReconciliationSignal = Object.freeze({
  BodyChanged: 'body-changed',
  CommentMissing: 'comment-missing',
  ForeignComment: 'foreign-comment',
  HeadMoved: 'head-moved',
  ReviewMissing: 'review-missing',
  StalePosting: 'stale-posting',
  ThreadStateChanged: 'thread-state-changed',
  UnknownPendingReview: 'unknown-pending-review',
} as const);

export type ReconciliationSignal = (typeof ReconciliationSignal)[keyof typeof ReconciliationSignal];

/**
 * Defines the side of a pull request's diff a comment is anchored to.
 *
 * The values are spelled as GitHub's review API spells a comment's side.
 */
export const DiffSide = Object.freeze({
  Left: 'LEFT',
  Right: 'RIGHT',
} as const);

export type DiffSide = (typeof DiffSide)[keyof typeof DiffSide];

/**
 * Defines the kind of event a round's history records.
 */
export const HistoryKind = Object.freeze({
  /**
   * The closing of a drafted item as posted, from its comment in a submitted review other than the
   * round's own, as when the finding was posted by hand after GitHub's secondary rate limit refused
   * the recorded route.
   *
   * A comment posted by hand through GitHub's pull request comments endpoint is a submitted review
   * of its own.
   */
  AdoptedFromOutsideReview: 'adopted-from-outside-review',
  Closed: 'closed',
  CompositionRecorded: 'composition-recorded',
  HeadMoved: 'head-moved',
  ItemsAdded: 'items-added',
  ItemsFoldedIn: 'items-folded-in',
  Migrated: 'migrated',
  PendingCreated: 'pending-created',
  PendingRebuilt: 'pending-rebuilt',
  Posting: 'posting',
  /**
   * A post that never reached GitHub or that GitHub refused, whose items return to drafts so they
   * can be posted again.
   */
  PostingFailed: 'posting-failed',
  Published: 'published',
  Rebased: 'rebased',
  Reconciled: 'reconciled',
  Replied: 'replied',
  RoundStarted: 'round-started',
  Submitted: 'submitted',
  Superseded: 'superseded',
  Withheld: 'withheld',
} as const);

export type HistoryKind = (typeof HistoryKind)[keyof typeof HistoryKind];

/**
 * Defines where a ledger item came from.
 */
export const ItemOrigin = Object.freeze({
  Human: 'human',
  Migrated: 'migrated',
  Review: 'review',
} as const);

export type ItemOrigin = (typeof ItemOrigin)[keyof typeof ItemOrigin];

/**
 * Defines the state a pending item is in.
 */
export const PendingState = Object.freeze({
  Drafted: 'drafted',
  OnGithubPending: 'on-github-pending',
  Posting: 'posting',
  Withheld: 'withheld',
} as const);

export type PendingState = (typeof PendingState)[keyof typeof PendingState];

/**
 * Defines the way a closed item closed.
 */
export const ClosedState = Object.freeze({
  DeferredToFollowUp: 'deferred-to-follow-up',
  Dropped: 'dropped',
  FixedBeforePost: 'fixed-before-post',
  Posted: 'posted',
} as const);

export type ClosedState = (typeof ClosedState)[keyof typeof ClosedState];

/**
 * Defines how the author addressed a posted item.
 */
export const AddressedKind = Object.freeze({
  Declined: 'declined',
  Deferred: 'deferred',
  Fixed: 'fixed',
} as const);

export type AddressedKind = (typeof AddressedKind)[keyof typeof AddressedKind];

/**
 * Defines how a posted item's thread came to be resolved.
 */
export const ResolvedFrom = Object.freeze({
  ...AddressedKind,
  Withdrawn: 'withdrawn',
} as const);

export type ResolvedFrom = (typeof ResolvedFrom)[keyof typeof ResolvedFrom];

/**
 * Defines where the conversation on a posted item stands.
 */
export const ReplyStateKind = Object.freeze({
  Addressed: 'addressed',
  Open: 'open',
  Resolved: 'resolved',
} as const);

export type ReplyStateKind = (typeof ReplyStateKind)[keyof typeof ReplyStateKind];

/**
 * Defines whether a review on GitHub is still pending or has been submitted.
 */
export const GithubReviewState = Object.freeze({
  Pending: 'pending',
  Submitted: 'submitted',
} as const);

export type GithubReviewState = (typeof GithubReviewState)[keyof typeof GithubReviewState];

/**
 * Defines how a set of items is published to GitHub, as a submitted review or as replies.
 */
export const PublicationRoute = Object.freeze({
  Reply: 'reply',
  Review: 'review',
} as const);

export type PublicationRoute = (typeof PublicationRoute)[keyof typeof PublicationRoute];

/**
 * Defines the kind of reason a round's review is not on GitHub.
 */
export const NotOnGitHubKind = Object.freeze({
  HeadMoved: 'head-moved',
  PostModeNone: 'post-mode-none',
  Superseded: 'superseded',
  Withheld: 'withheld',
} as const);

export type NotOnGitHubKind = (typeof NotOnGitHubKind)[keyof typeof NotOnGitHubKind];

/**
 * Defines the states a pull request's review ledger is found in.
 *
 * The review workflow runs from GitHub's state alone, so every state a ledger can be unusable in is
 * reported to the caller rather than failing the run.
 */
export const LedgerAvailability = Object.freeze({
  Absent: 'absent',
  /**
   * The ledger was written by a newer schema version, so it is read and never written.
   */
  Newer: 'newer',
  Present: 'present',
  /**
   * A ledger whose corrupt file the load that found it moved aside, leaving in its place a marker
   * that names where the file went. A later load finds that marker as a present ledger.
   */
  Quarantined: 'quarantined',
  /**
   * A ledger that could not be read, because an I/O failure kept its file from being read, another
   * session held the lock a corrupt file's quarantine needs, or the move aside failed.
   */
  Unreadable: 'unreadable',
} as const);

export type LedgerAvailability = (typeof LedgerAvailability)[keyof typeof LedgerAvailability];

/**
 * Defines the states a ledger is found in that leave it never written.
 */
export type ReadOnlyLedgerAvailability = Exclude<
  LedgerAvailability,
  | typeof LedgerAvailability.Absent
  | typeof LedgerAvailability.Present
  | typeof LedgerAvailability.Quarantined
>;

/**
 * Defines what settles the round state of a history kind that does not settle it alone.
 */
export const RoundStateSource = Object.freeze({
  ByMigration: 'by-migration',
  ByPublishPostMode: 'by-publish-post-mode',
  ByStartPostMode: 'by-start-post-mode',
} as const);

export type RoundStateSource = (typeof RoundStateSource)[keyof typeof RoundStateSource];

/**
 * Defines the round state each kind of history event leaves its round in.
 *
 * A `null` entry means the kind leaves the round's state as it was. A `by-` entry means the kind
 * alone does not settle the state: the post mode the round started or was published with settles
 * it, or the migration does.
 */
export const RoundStateOfHistoryKind = {
  [HistoryKind.AdoptedFromOutsideReview]: null,
  [HistoryKind.Closed]: RoundState.Closed,
  [HistoryKind.CompositionRecorded]: null,
  [HistoryKind.HeadMoved]: null,
  [HistoryKind.ItemsAdded]: null,
  [HistoryKind.ItemsFoldedIn]: null,
  [HistoryKind.Migrated]: RoundStateSource.ByMigration,
  [HistoryKind.PendingCreated]: RoundState.Pending,
  [HistoryKind.PendingRebuilt]: RoundState.Pending,
  [HistoryKind.Posting]: null,
  [HistoryKind.PostingFailed]: null,
  [HistoryKind.Published]: RoundStateSource.ByPublishPostMode,
  [HistoryKind.Rebased]: null,
  [HistoryKind.Reconciled]: null,
  [HistoryKind.Replied]: null,
  [HistoryKind.RoundStarted]: RoundStateSource.ByStartPostMode,
  [HistoryKind.Submitted]: RoundState.Submitted,
  [HistoryKind.Superseded]: RoundState.Superseded,
  [HistoryKind.Withheld]: null,
} as const satisfies Record<HistoryKind, null | RoundState | RoundStateSource>;

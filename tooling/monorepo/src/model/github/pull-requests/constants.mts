/**
 * Defines how a selection of open pull requests treats a draft.
 */
export const DraftFilter = Object.freeze({
  Any: 'any',
  None: 'none',
  Only: 'only',
} as const);

/**
 * Defines the treatment of drafts a selection takes, as one of the {@link DraftFilter} values.
 */
export type DraftFilter = (typeof DraftFilter)[keyof typeof DraftFilter];

/**
 * Defines the state of a stream whose every pull request is known to be level with its base.
 */
export const PullRequestStreamState = Object.freeze({
  Current: 'current',
} as const);

export type PullRequestStreamState =
  (typeof PullRequestStreamState)[keyof typeof PullRequestStreamState];

/**
 * Defines how much of a named pull request's stream an operation acts on.
 */
export const StreamScope = Object.freeze({
  Named: 'named',
  Whole: 'whole',
} as const);

export type StreamScope = (typeof StreamScope)[keyof typeof StreamScope];

/**
 * Defines the part a pull request of a stream plays in an operation on that stream.
 */
export const StreamMemberRole = Object.freeze({
  Context: 'context',
  Work: 'work',
} as const);

export type StreamMemberRole = (typeof StreamMemberRole)[keyof typeof StreamMemberRole];

/**
 * Defines the cell the stream-sessions table shows where a row holds no value.
 */
export const StreamSessionsAbsentCell = '-';

/**
 * Defines the branch that, beside every integration branch, a pull request based on it starts a
 * stream from.
 */
export const PullRequestStreamDefaultTarget = 'main';

/**
 * Defines the characters of a commit's id that a line naming the commit shows.
 */
export const ShortShaLength = 7;

/**
 * Defines the header rows of the re-review survey's table.
 */
export const ReReviewTableHeader = [
  '| PR | Author | Draft | Review on | Commits since | Author replied |',
  '| --- | --- | --- | --- | --- | --- |',
] as const;

/**
 * Defines whose open pull requests a survey of pull request streams lists.
 */
export const PullRequestAuthorKind = Object.freeze({
  Any: 'any',
  Named: 'named',
  SignedIn: 'signed-in',
} as const);

/**
 * Defines whose open pull requests a survey lists, as one of the {@link PullRequestAuthorKind}
 * values.
 */
export type PullRequestAuthorKind =
  (typeof PullRequestAuthorKind)[keyof typeof PullRequestAuthorKind];

export const CheckResult = Object.freeze({
  ActionRequired: 'ACTION_REQUIRED',
  Error: 'ERROR',
  Expected: 'EXPECTED',
  Failure: 'FAILURE',
  InProgress: 'IN_PROGRESS',
  Neutral: 'NEUTRAL',
  Pending: 'PENDING',
  Queued: 'QUEUED',
  Requested: 'REQUESTED',
  Skipped: 'SKIPPED',
  StartupFailure: 'STARTUP_FAILURE',
  Success: 'SUCCESS',
  TimedOut: 'TIMED_OUT',
  Waiting: 'WAITING',
} as const);

export type CheckResult = (typeof CheckResult)[keyof typeof CheckResult];

export const FailingCheckResult = Object.freeze({
  ActionRequired: CheckResult.ActionRequired,
  Error: CheckResult.Error,
  Failure: CheckResult.Failure,
  StartupFailure: CheckResult.StartupFailure,
  TimedOut: CheckResult.TimedOut,
} as const);

export type FailingCheckResult = (typeof FailingCheckResult)[keyof typeof FailingCheckResult];

export const PendingCheckResult = Object.freeze({
  Expected: CheckResult.Expected,
  InProgress: CheckResult.InProgress,
  Pending: CheckResult.Pending,
  Queued: CheckResult.Queued,
  Requested: CheckResult.Requested,
  Waiting: CheckResult.Waiting,
} as const);

export type PendingCheckResult = (typeof PendingCheckResult)[keyof typeof PendingCheckResult];

/**
 * Defines the check results that count as passing.
 *
 * A neutral or a skipped conclusion counts because GitHub treats either as passing when it decides
 * whether a check lets a pull request merge.
 */
export const PassingCheckResult = Object.freeze({
  Neutral: CheckResult.Neutral,
  Skipped: CheckResult.Skipped,
  Success: CheckResult.Success,
} as const);

export type PassingCheckResult = (typeof PassingCheckResult)[keyof typeof PassingCheckResult];

export const GitHubPullRequestState = Object.freeze({
  Closed: 'CLOSED',
  Merged: 'MERGED',
  Open: 'OPEN',
} as const);

export type GitHubPullRequestState =
  (typeof GitHubPullRequestState)[keyof typeof GitHubPullRequestState];

export const ActivityState = Object.freeze({
  Comment: 'COMMENT',
} as const);

export type ActivityState = (typeof ActivityState)[keyof typeof ActivityState];

/**
 * Defines the conditions that can end a watch of pull requests.
 */
export const WatchEndCondition = Object.freeze({
  ChecksConcluded: 'checks-concluded',
  Closed: 'closed',
  Settled: 'settled',
} as const);

export type WatchEndCondition = (typeof WatchEndCondition)[keyof typeof WatchEndCondition];

export const WatchEndWord = {
  [WatchEndCondition.ChecksConcluded]: 'concluded',
  [WatchEndCondition.Closed]: 'closed',
  [WatchEndCondition.Settled]: 'settled',
} as const satisfies Record<WatchEndCondition, string>;

/**
 * Defines the statuses GitHub lists a pull request's changed file under.
 */
export const PullRequestFileStatus = Object.freeze({
  Added: 'added',
  Changed: 'changed',
  Copied: 'copied',
  Modified: 'modified',
  Removed: 'removed',
  Renamed: 'renamed',
  Unchanged: 'unchanged',
} as const);

export type PullRequestFileStatus =
  (typeof PullRequestFileStatus)[keyof typeof PullRequestFileStatus];

export const CheckVerdict = {
  Failure: 'failure',
  Missing: 'missing',
  Pending: 'pending',
  Success: 'success',
} as const;

export type CheckVerdict = (typeof CheckVerdict)[keyof typeof CheckVerdict];

/**
 * Defines the states a pull request's checks are summed up in.
 */
export const CheckState = Object.freeze({
  Failing: 'failing',
  None: 'none',
  Passing: 'passing',
  Pending: 'pending',
} as const);

export type CheckState = (typeof CheckState)[keyof typeof CheckState];

/**
 * Defines the values GitHub's GraphQL API gives a pull request's `mergeable` field.
 */
export const MergeableState = Object.freeze({
  Conflicting: 'CONFLICTING',
  Mergeable: 'MERGEABLE',
  Unknown: 'UNKNOWN',
} as const);

export type MergeableState = (typeof MergeableState)[keyof typeof MergeableState];

/**
 * Defines whether a pull request's branch conflicts with its base.
 *
 * GitHub reports a pull request's mergeability as unknown for a while after a push, so the answer
 * can be unknown as well as yes or no.
 */
export const BaseConflict = Object.freeze({
  Clean: 'clean',
  Conflicting: 'conflicting',
  Unknown: 'unknown',
} as const);

export type BaseConflict = (typeof BaseConflict)[keyof typeof BaseConflict];

/**
 * Defines the prefix that names a branch as the origin remote tracks it.
 */
export const OriginRemotePrefix = 'origin/';

/**
 * Defines the verdicts the pull request write gate gives a push or a write.
 */
export const WriteGateVerdictKind = Object.freeze({
  Advise: 'advise',
  Deny: 'deny',
  Pass: 'pass',
} as const);

/**
 * Defines a verdict of the write gate, as one of the {@link WriteGateVerdictKind} values.
 */
export type WriteGateVerdictKind = (typeof WriteGateVerdictKind)[keyof typeof WriteGateVerdictKind];

/**
 * Defines the text of the denial of a force push to a branch other than main that pins no lease.
 */
export const WriteGateDenyReason =
  'A force push to a branch other than main must pin its lease to the sha it expects, as ' +
  '--force-with-lease=<branch>:<sha>, or carry --force-if-includes.';

/**
 * Defines the opening sentence of the write gate's advice.
 */
export const WriteGateAdviceLead = 'Another session is writing on this pull request.';

/**
 * Defines the words that introduce the owner in the write gate's advice.
 */
export const WriteGateOwnerLead = 'Owner: ';

/**
 * Defines the words the write gate's advice gives for an owner where no session owns the pull
 * request.
 */
export const WriteGateNoOwnerText = 'no session owns this pull request';

/**
 * Defines the words that introduce the integrate command in the write gate's advice.
 */
export const WriteGateIntegrateLead = 'To bring its work in, run: ';

/**
 * Defines the words that introduce the writing sessions in the write gate's advice.
 */
export const WriteGateWritingLead = 'Writing sessions: ';

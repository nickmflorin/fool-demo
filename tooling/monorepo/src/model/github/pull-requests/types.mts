import type { Result } from '@tooling/lib/errors';

import type { CiRun } from './ci-run.mts';
import type {
  BaseConflict,
  DraftFilter,
  MergeableState,
  PullRequestAuthorKind,
  PullRequestStreamState,
  StreamMemberRole,
  WatchEndCondition,
  WriteGateVerdictKind,
} from './constants.mts';
import type {
  OpenPullRequestsError,
  OriginFetchError,
  ReReviewReadError,
  StackCycleError,
} from './errors.mts';
import type { OpenPullRequests } from './open-pull-requests.mts';
import type { PullRequestFileSchema } from './schemas.mts';
import type { PullRequestStacks } from './stacks.mts';
import type { IPullRequestStatesGit, IPullRequestStatesGitHub } from './state/types.mts';
import type { PullRequestStatus } from './status.mts';
import type { MergeHoldKind, WatchEventKind } from '../../../config/pull-requests/landing.mts';
import type { PullRequestOperation } from '../../../config/pull-requests/orchestration.mts';
import type {
  BranchSessions,
  IBranchSessionsGit,
  LiveSessions,
  LiveSessionsUnreadableError,
  LocatedBranchSessionsOptions,
  StreamOutcome,
} from '../../claude/index.mts';
import type { MergeBaseOptions, RevisionRange } from '../../rebase/types.mts';
import type {
  FeedbackInventoryCoordinates,
  FeedbackInventoryReading,
  FeedbackInventorySource,
  IFeedbackInventory,
} from '../reviews/feedback/types.mts';
import type { LedgerKey, LedgerUnreadable, ReviewLedger } from '../reviews/ledger/index.mts';
import type { IReReviewGitHub } from '../reviews/re-review/index.mts';
import type { DateTime } from 'luxon';
import type { z } from 'zod';

export type PullRequestFile = z.infer<typeof PullRequestFileSchema>;

/**
 * Defines an open pull request, with the branches it merges between.
 */
export interface OpenPullRequest {
  readonly authorLogin: string;
  readonly baseRef: string;
  readonly headRef: string;
  /**
   * The commit the head branch pointed at when the listing was read, which a later push leaves
   * behind.
   */
  readonly headSha: string;
  readonly isDraft: boolean;
  readonly number: number;
  readonly title: string;
}

/**
 * Defines the filters {@link OpenPullRequests.select} keeps a pull request by, where a filter left
 * out keeps every pull request.
 */
export interface SelectOpenPullRequestsOptions {
  readonly author?: string;
  readonly base?: string;
  /**
   * The treatment of drafts.
   *
   * @default DraftFilter.Any
   */
  readonly drafts?: DraftFilter;
  readonly exclude?: readonly number[];
  /**
   * The numbers of the pull requests to keep, where an empty list keeps every number.
   */
  readonly numbers?: readonly number[];
}

/**
 * Defines what {@link IOpenPullRequestsClient.getOpenPullRequests} lists open pull requests by.
 */
export interface OpenPullRequestsOptions {
  /**
   * The author whose pull requests are listed, or every author's where left out.
   */
  readonly author?: string;
  /**
   * The most pull requests a listing of one author's asks for.
   */
  readonly limit: string;
  /**
   * The search text `gh pr list --search` filters the listing by, or no search where left out.
   */
  readonly search?: string;
}

/**
 * Defines the GitHub reads that listing and selecting open pull requests ask of a client.
 */
export interface IOpenPullRequestsClient {
  /**
   * Lists open pull requests, an author's where one is given and every author's otherwise, as JSON
   * that `gh pr list` prints or the paged read of every author's returns.
   *
   * @returns {null | string} The JSON, or `null` where the command fails.
   */
  getOpenPullRequests(options: OpenPullRequestsOptions): null | string;
  /**
   * Reads the login of the user the GitHub CLI is signed in as.
   *
   * @returns {null | string} The login, or `null` where the command fails.
   */
  getSignedInLogin(): null | string;
}

/**
 * Defines the author whose open pull requests {@link OpenPullRequests.read} lists, and the client
 * it lists them through.
 */
export interface ReadOpenPullRequestsOptions {
  readonly author: string;
  readonly client: IOpenPullRequestsClient;
}

export interface ReadReviewedByOptions {
  readonly author?: string;
  readonly client: Pick<IOpenPullRequestsClient, 'getOpenPullRequests'>;
  readonly reviewer: string;
}

/**
 * Defines the client {@link OpenPullRequests.readAll} lists every author's open pull requests
 * through.
 */
export interface ReadAllOpenPullRequestsOptions {
  readonly client: IOpenPullRequestsClient;
}

/**
 * Defines an open pull request as a stack holds it.
 */
export interface StackedPullRequest extends OpenPullRequest {
  /**
   * Whether a merge beneath the pull request has moved its base, leaving its branch to be rebased
   * onto the new one.
   */
  readonly rebaseQueued: boolean;
}

/**
 * Defines the pull requests {@link PullRequestStream.of} builds a stream from, and the branch
 * beneath them.
 */
export interface PullRequestStreamOptions {
  readonly base: string;
  readonly bottom: StackedPullRequest;
  readonly descendants: readonly StackedPullRequest[];
}

/**
 * Defines the pull requests an operation was named on, and the operation, that
 * {@link PullRequestStream.membersFor} gives each of a stream's pull requests its role by.
 */
export interface PullRequestStreamMembersOptions {
  /**
   * The numbers of the pull requests the operation was named on.
   */
  readonly named: ReadonlySet<number>;
  /**
   * The operation, where an operation left out acts on the named pull requests alone.
   */
  readonly operation?: PullRequestOperation;
}

/**
 * Defines a pull request of a stream with the role it plays in an operation.
 */
export interface StreamMember {
  readonly pullRequest: StackedPullRequest;
  readonly role: StreamMemberRole;
}

/**
 * Defines a pull request of a stream with the outcome of the sessions found on its own head
 * branch.
 */
export interface StreamMemberHolder {
  readonly member: StreamMember;
  readonly outcome: StreamOutcome;
}

/**
 * Defines the view of a {@link PullRequestStream}, or of one of its pull requests, that an outcome
 * is computed from.
 */
export interface IPullRequestStream {
  /**
   * The head branches the outcome is computed over, from the bottom upward.
   */
  readonly branches: readonly string[];
}

/**
 * Defines the outcome of a stream whose every pull request is known to be level with its base.
 *
 * @template Outcome The outcome computed for a stream.
 */
export interface PullRequestStreamCurrentOutcome<Outcome> {
  /**
   * The outcome computed for the stream, as it would be for a stream that is behind.
   */
  readonly claim: Outcome;
  readonly kind: typeof PullRequestStreamState.Current;
}

/**
 * Defines the outcome a stream is given: the one computed for it where it is behind, or a
 * {@link PullRequestStreamCurrentOutcome} carrying that outcome where it is current.
 *
 * @template Outcome The outcome computed for a stream.
 */
export type PullRequestStreamOutcome<Outcome> = Outcome | PullRequestStreamCurrentOutcome<Outcome>;

/**
 * Defines the fields every {@link StackedPullRequestEntry} carries, whatever its stream's outcome.
 */
interface StackedPullRequestFields {
  /**
   * The commits the pull request is behind its base, or `null` where the count is unknown.
   */
  readonly behind: null | number;
  readonly branch: string;
  readonly number: number;
  readonly worktree: null | string;
}

/**
 * Defines one stacked pull request with the commits it is behind and its stream's outcome, where a
 * stream that is behind names its bottom pull request and a current stream names none.
 *
 * @template Outcome The outcome computed for a stream.
 */
export type StackedPullRequestEntry<Outcome> = StackedPullRequestFields &
  (
    | { readonly bottom: null; readonly outcome: PullRequestStreamCurrentOutcome<Outcome> }
    | { readonly bottom: number; readonly outcome: Outcome }
  );

/**
 * Defines one row of the stream-sessions report: a stacked pull request with the outcome of the
 * sessions found on its stream.
 */
export type StreamSessionsReportRow = StackedPullRequestEntry<StreamOutcome>;

/**
 * Defines the commit counts, the outcome and the worktrees a stream's entries are built from.
 *
 * @template Outcome The outcome computed for a stream.
 */
export interface PullRequestStatusesOptions<Outcome> {
  /**
   * The commits a pull request is behind its base, or `null` where the count is unknown.
   */
  readonly behindOf: (pullRequest: StackedPullRequest) => null | number;
  /**
   * The outcome of a stream, which a current stream carries as the claim of its current outcome.
   */
  readonly outcomeOf: (stream: IPullRequestStream) => Outcome;
  readonly worktreeByBranch: ReadonlyMap<string, string>;
}

/**
 * Defines the target branches {@link PullRequestStacks.of} arranges the pull requests toward.
 */
export interface PullRequestStacksOptions {
  /**
   * The branches a pull request based on one of them starts a stream from. A pull request whose
   * head is one of them belongs to no stream.
   */
  readonly targets: readonly string[];
}

/**
 * Defines the merge {@link PullRequestStacks.afterMerge} applies to the stacks.
 */
export interface PullRequestStacksAfterMergeOptions {
  /**
   * The head branch of the pull request that merged.
   */
  readonly mergedHeadRef: string;
  /**
   * The branch each pull request based on the merged one moves to.
   */
  readonly newBase: string;
}

/**
 * Defines whose open pull requests a {@link PullRequestStreamSurvey} lists: every author's, a named
 * login's, or those of the user the GitHub CLI is signed in as.
 */
export type PullRequestAuthorSelection =
  | { readonly kind: typeof PullRequestAuthorKind.Any; readonly login?: never }
  | { readonly kind: typeof PullRequestAuthorKind.Named; readonly login: string }
  | { readonly kind: typeof PullRequestAuthorKind.SignedIn; readonly login?: never };

/**
 * Defines the git operations a {@link PullRequestStreamSurvey} asks of the checkout.
 */
export interface IPullRequestStreamSurveyGit extends IBranchSessionsGit {
  fetchOrigin(): boolean;
  getIntegrationBranches(): readonly string[];
  getWorktreesByBranch(): ReadonlyMap<string, string>;
}

/**
 * Defines the part of the repository a {@link PullRequestStreamSurvey} reads the sessions on the
 * checkout's branches from.
 */
export interface IPullRequestStreamSurveyRepository {
  sessions(options: LocatedBranchSessionsOptions): BranchSessions;
}

/**
 * Defines the checkout, the clients and the clock a {@link PullRequestStreamSurvey} is built over.
 */
export interface PullRequestStreamSurveyOptions {
  /**
   * The root of the work tree whose sessions the survey looks up.
   */
  readonly checkoutRoot: string;
  readonly client: IOpenPullRequestsClient;
  readonly git: IPullRequestStreamSurveyGit;
  readonly home: string;
  readonly now: DateTime<true>;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly repository: IPullRequestStreamSurveyRepository;
  readonly warn: (line: string) => void;
}

/**
 * Defines the pull requests one {@link PullRequestStreamSurvey.run} surveys, and where it finds
 * the sessions that may hold their streams.
 */
export interface PullRequestStreamSurveyRunOptions {
  readonly authors: PullRequestAuthorSelection;
  /**
   * The filters a listed pull request must pass to be stacked, which leave the survey's listing
   * whole.
   */
  readonly filters: SelectOpenPullRequestsOptions;
  /**
   * The ids of the live sessions, each also serving as its session's name, where a list that is not
   * empty stands in for reading them.
   */
  readonly liveSessionIds: readonly string[];
  /**
   * The directory Claude Code keeps its session transcripts in.
   *
   * @default `<home>/.claude/projects`
   */
  readonly projectsDirectory?: string;
  readonly selfSessionId: string;
}

/**
 * Defines the errors a {@link PullRequestStreamSurvey.run} can fail with.
 */
export type PullRequestStreamSurveyError =
  | LiveSessionsUnreadableError
  | OpenPullRequestsError
  | OriginFetchError
  | StackCycleError;

/**
 * Defines the survey's findings and the session sources a {@link SurveyedPullRequestStreams} is
 * built over.
 */
export interface SurveyedPullRequestStreamsOptions extends Pick<
  PullRequestStreamSurveyOptions,
  'checkoutRoot' | 'git' | 'now' | 'repository'
> {
  readonly listing: OpenPullRequests;
  readonly live: LiveSessions;
  readonly projectsDirectory: string;
  readonly selfSessionId: string;
  readonly stacks: PullRequestStacks;
}

export interface CheckContextInput {
  readonly name: string;
  readonly result: string;
  readonly startedAt: null | string;
  readonly workflow: null | string;
}

export interface PullRequestActivityInput {
  readonly at: string;
  readonly author: string;
  readonly state: null | string;
  readonly url: string;
}

export interface LatestReviewInput {
  readonly author: string;
  readonly state: string;
}

export interface PullRequestStatusInput {
  readonly activity: readonly PullRequestActivityInput[];
  readonly baseRef: string;
  readonly baseSha: string;
  readonly checks: readonly CheckContextInput[];
  readonly headRef: string;
  readonly headSha: string;
  readonly isDraft: boolean;
  readonly latestReviews: readonly LatestReviewInput[];
  readonly mergeable: MergeableState;
  readonly number: number;
  readonly reviewDecision: null | string;
  readonly state: string;
  readonly viewer: string;
}

export interface WatchEvent {
  readonly kind: WatchEventKind;
  readonly line: string;
}

export interface EventsSinceOptions {
  readonly since: string;
}

/**
 * Defines what a conflict read of the CI watch is given: the git it fetches and trial-merges
 * through, and the conflict state the previous read found, or null where there was none.
 */
export interface WatchConflictOptions {
  readonly git: Pick<IPullRequestStatesGit, 'fetchOriginRefs' | 'trialMerge'>;
  readonly previous: BaseConflict | null;
}

/**
 * Defines what a conflict read of the CI watch returns: the events it raised, and the conflict
 * state it found, clean or conflicting, or null where the fetch or the trial merge failed.
 */
export interface WatchConflictReading {
  readonly conflict: BaseConflict | null;
  readonly events: readonly WatchEvent[];
}

export interface WatchEndOptions {
  readonly expected: number;
  readonly until: WatchEndCondition;
}

export interface CiRunInput {
  readonly conclusion: null | string;
  readonly headSha: string;
  readonly status: string;
  readonly url: string;
}

export interface MergeHold {
  readonly detail: string;
  readonly kind: MergeHoldKind;
  readonly line: string;
}

export interface PullRequestSize {
  readonly files: number;
  readonly number: number;
}

export interface PullRequestOverlap {
  readonly first: number;
  readonly paths: readonly string[];
  readonly second: number;
}

/**
 * Defines a pull request's branches and the files it changes.
 */
export interface PullRequestFootprint {
  readonly baseRef: string;
  /**
   * The paths the pull request changes since the merge base of its head and its base.
   */
  readonly changedFiles: readonly string[];
  readonly headRef: string;
  readonly number: number;
}

/**
 * Defines the git operations {@link PullRequestFootprints.read} asks of the checkout.
 */
export interface IPullRequestFootprintsGit {
  fetchOrigin(): boolean;
  getChangedPaths(range: RevisionRange): Result<readonly string[], Error>;
  getMergeBase(options: MergeBaseOptions): Result<string, Error>;
}

/**
 * Defines the pull requests {@link PullRequestFootprints.read} reads, the repository that holds
 * them, and the clients it reads them through.
 */
export interface ReadPullRequestFootprintsOptions {
  readonly git: IPullRequestFootprintsGit;
  readonly github: Pick<IPullRequestStatesGitHub, 'getPullRequestStatus'>;
  readonly numbers: readonly number[];
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the one pull request whose footprint a read covers.
 */
export interface PullRequestFootprintReadOptions extends Omit<
  ReadPullRequestFootprintsOptions,
  'numbers'
> {
  readonly pullRequest: number;
}

/**
 * Defines the pull request a merge targets: one named by number in a repository, or the open pull
 * request of a branch.
 */
export type MergeTargetInput =
  | {
      readonly branch: string;
      readonly headOwner?: string;
      readonly number?: never;
      readonly owner?: never;
      readonly repo?: never;
      readonly repository?: { readonly owner: string; readonly repo: string };
    }
  | {
      readonly branch?: never;
      readonly headOwner?: never;
      readonly number: number;
      readonly owner: string;
      readonly repo: string;
      readonly repository?: never;
    };

/**
 * Defines the GitHub read a {@link MergeTarget} looks up a branch's open pull request through.
 */
export interface IMergeTargetGitHub {
  getPullRequestNumber(options: {
    readonly branch: string;
    readonly headOwner?: string;
    readonly owner: string;
    readonly repo: string;
    readonly state: 'open';
  }): null | number;
}

/**
 * Defines what {@link MergeTarget.coordinatesIn} resolves a merge's pull request with.
 */
export interface MergeTargetResolveOptions {
  readonly gitHub: IMergeTargetGitHub;
  readonly origin: null | { readonly owner: string; readonly repository: string };
  readonly placeholders: { readonly owner: string; readonly repo: string };
}

/**
 * Defines the pull request a merge targets, as it is named in a message and resolved to the
 * coordinates its feedback is read at.
 */
export interface IMergeTarget {
  coordinatesIn(options: MergeTargetResolveOptions): FeedbackInventoryCoordinates | null;
  readonly name: string;
}

/**
 * Defines the parts of a review ledger that {@link readLedgeredFeedback} reads feedback against.
 */
export type LedgeredFeedbackLedger = Pick<ReviewLedger, 'availability' | 'reviewClaimedCommentIds'>;

/**
 * Defines the pull request {@link readLedgeredFeedback} reads, and the readers of its review ledger
 * and its feedback.
 */
export interface LedgeredFeedbackOptions<
  Failure extends Error,
  Ledger extends LedgeredFeedbackLedger,
> {
  readonly coordinates: FeedbackInventoryCoordinates;
  readonly readLedger: (key: LedgerKey) => {
    readonly failure: LedgerUnreadable | null;
    readonly ledger: Ledger;
  };
  readonly source: FeedbackInventorySource<Failure>;
}

/**
 * Defines a reading of a pull request's feedback beside the review ledger it was read against and
 * the failure to read that ledger, or null.
 */
export interface LedgeredFeedback<Failure extends Error, Ledger extends LedgeredFeedbackLedger> {
  readonly failure: LedgerUnreadable | null;
  readonly ledger: Ledger;
  readonly reading: Result<FeedbackInventoryReading, Failure>;
}

/**
 * Defines the GitHub reads a {@link ReReviewSurvey} asks of a client.
 */
export interface IReReviewSurveyClient
  extends
    IReReviewGitHub,
    Pick<IOpenPullRequestsClient, 'getOpenPullRequests' | 'getSignedInLogin'> {}

/**
 * Defines the repository and the author whose open pull requests {@link ReReviewSurvey.read}
 * surveys, and the client it reads them through.
 */
export interface ReadReReviewSurveyOptions {
  readonly author?: string;
  readonly client: IReReviewSurveyClient;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the errors a {@link ReReviewSurvey.read} can fail with.
 */
export type ReReviewSurveyError = OpenPullRequestsError | ReReviewReadError;

export interface MergeGateInput {
  readonly admin: boolean;
  readonly after: null | PullRequestStatus;
  readonly baseCi: CiRun | null;
  readonly feedback: Pick<
    IFeedbackInventory,
    'awaitingReply' | 'ownPendingComments' | 'unrepliedOwn'
  >;
  readonly status: PullRequestStatus;
}

export interface GitPushForceInput {
  readonly hasForceIfIncludes: boolean;
  readonly hasPinnedLease: boolean;
  readonly isForced: boolean;
}

export interface PullRequestWriteGateInput {
  readonly force: GitPushForceInput | null;
  readonly integrateCommand: string;
  readonly ownerName: null | string;
  readonly targetsMain: boolean;
  readonly writingSessionNames: readonly string[];
}

export type WriteGateVerdict =
  | {
      readonly kind: typeof WriteGateVerdictKind.Advise;
      readonly reason?: never;
      readonly text: string;
    }
  | {
      readonly kind: typeof WriteGateVerdictKind.Deny;
      readonly reason: string;
      readonly text?: never;
    }
  | {
      readonly kind: typeof WriteGateVerdictKind.Pass;
      readonly reason?: never;
      readonly text?: never;
    };

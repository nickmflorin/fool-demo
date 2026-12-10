import type { ReadinessLookup } from '@tooling/github/pull-requests/references';
import type { Result } from '@tooling/lib/errors';
import type {
  BranchCoordination,
  FeedbackInventoryCoordinates,
  NoticedFeedbackReading,
  OpenPullRequests,
} from '@tooling/monorepo/model';
import type {
  AfterPushPullRequest,
  AttentionObligations,
  FeedbackPoliciesByOrigin,
  IPrWorkflowSettings,
  PullRequestAttentionOptions,
} from '@tooling/monorepo/model/pr-workflow';

/**
 * Defines a request for the unanswered review feedback on one pull request, read from a checkout
 * and grouped under the after-push policies.
 */
export interface NoticedFeedbackRequest {
  readonly coordinates: FeedbackInventoryCoordinates;
  readonly policies: FeedbackPoliciesByOrigin;
  readonly root: string;
}

/**
 * Defines a request about the branch a push left, read from the checkout at `root`.
 */
export interface PushedBranchRequest {
  readonly branch: string;
  readonly root: string;
}

/**
 * Defines a request for the attention state of the pull request with the given number on a pushed
 * branch.
 */
export interface AttentionStateRequest extends PushedBranchRequest {
  readonly number: number;
}

/**
 * Defines the owner, the pushing session and the standing of a pushed branch's pull request, with
 * the head the push left.
 *
 * The owner and the session are session ids, and `ownerName` is the owner's display name, which the
 * notice text shows.
 */
export interface AttentionState extends Pick<
  PullRequestAttentionOptions,
  'owner' | 'ownerName' | 'session' | 'standing'
> {
  readonly headSha: null | string;
}

/**
 * Defines what the after-push hook reads and records through: a push's checkout, pull requests,
 * attention state, settings and review feedback, and the coordination ledger and obligations of the
 * pushed branch.
 */
export interface AfterPushOptions {
  readonly attentionStateOf: (request: AttentionStateRequest) => AttentionState;
  readonly checkoutRootOf: (cwd: string) => null | string;
  readonly ledgerOf: (request: PushedBranchRequest) => Pick<BranchCoordination, 'record'>;
  readonly noticedFeedbackOf: (request: NoticedFeedbackRequest) => NoticedFeedbackReading<Error>;
  readonly obligationsOf: (request: PushedBranchRequest) => Pick<AttentionObligations, 'record'>;
  readonly openPullRequestsOf: (root: string) => Result<OpenPullRequests, Error>;
  readonly originUrlOf: (root: string) => null | string;
  readonly pullRequestOf: (branch: string, lookup: ReadinessLookup) => AfterPushPullRequest | null;
  /**
   * The session whose told feedback ids are kept.
   */
  readonly session: string;
  readonly settingsOf: (root: string) => Promise<IPrWorkflowSettings>;
  /**
   * The directory that keeps the told feedback ids.
   */
  readonly stateDir: string;
}

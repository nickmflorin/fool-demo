import type { Result } from '@tooling/lib/errors';

import type {
  AttentionCause,
  AttentionObligationKind,
  AttentionStepKind,
  PullRequestMergeState,
} from './constants.mts';
import type { AttentionObligationsFailedError } from './errors.mts';
import type {
  AfterPushPolicy,
  AfterPushTrigger,
  SingleAfterPushTrigger,
  StackedAfterPushSetting,
} from '../../config/pr-workflow.mts';
import type { RejectedSetting, SettingsSource } from '../checks/index.mts';
import type {
  BranchCoordinationFailedError,
  LiveSessions,
  LiveSessionsUnreadableError,
} from '../claude/index.mts';
import type { PullRequestState } from '../github/pull-requests/state/pull-request-state.mts';
import type {
  BaseStanding,
  IPullRequestStatesCheckoutGit,
  IPullRequestStatesGitHub,
  IPullRequestStatesSessions,
  LocatedPullRequestStates,
  LocatedPullRequestStatesError,
} from '../github/pull-requests/state/types.mts';
import type { FeedbackOrigin } from '../github/reviews/feedback/constants.mts';
import type {
  FeedbackInventorySource,
  NoticedFeedbackGroup,
} from '../github/reviews/feedback/index.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the after-push policies under which a trigger calls for a reaction.
 */
export type ActingAfterPushPolicy = Exclude<AfterPushPolicy, typeof AfterPushPolicy.Never>;

/**
 * Defines what a push's pull request is found to be, which decides the after-push triggers that
 * apply to it.
 */
export interface AfterPushPullRequest {
  /**
   * The name of the branch the pull request is based on.
   */
  readonly baseRef: string;
  readonly isDraft: boolean;
  readonly isOpen: boolean;
  readonly mergeState: PullRequestMergeState;
  readonly number: number;
}

/**
 * Defines what {@link PullRequestAttention.of} decides the attention a pull request calls for from.
 */
export interface PullRequestAttentionOptions {
  /**
   * The event the attention is decided for.
   */
  readonly cause: AttentionCause;
  /**
   * The CI workflow's pull request trigger, which says whether CI runs on a pull request's base.
   */
  readonly ciTriggers: ICiPullRequestTriggers;
  readonly feedback: readonly NoticedFeedbackGroup[];
  readonly integrateCommand: string;
  /**
   * The id of the session that owns the pull request's work, or `null` where none does.
   */
  readonly owner: null | string;
  /**
   * The name the notice shows for the owner, where one is known, in place of the owner's id.
   */
  readonly ownerName?: string | undefined;
  readonly pullRequest: AfterPushPullRequest;
  /**
   * The id of the calling session, which `owner` is compared against.
   */
  readonly session: string;
  readonly settings: IPrWorkflowSettings;
  readonly stack: AfterPushStack | null;
  /**
   * The pull request's standing against its base, which decides whether the conflicts trigger
   * applies.
   */
  readonly standing: BaseStanding;
}

/**
 * Defines one step of attention a pull request calls for, with the policy that called for it.
 */
export interface AttentionStep {
  readonly kind: AttentionStepKind;
  /**
   * Whether the step runs beside the others rather than alone.
   */
  readonly parallel: boolean;
  /**
   * The policy that called for the step, or `null` for a step no policy gates.
   */
  readonly policy: ActingAfterPushPolicy | null;
  readonly pullRequest: number;
}

/**
 * Defines a step the calling session owes a pull request, which holds the session's stop open until
 * it is discharged or deferred.
 */
export interface AttentionObligation {
  readonly id: string;
  readonly kind: AttentionObligationKind;
  readonly pullRequest: number;
}

/**
 * Defines an {@link AttentionObligation} as the store holds it, with whether it is discharged, why
 * it was deferred, how often it has held a stop and when it was recorded.
 */
export interface StoredAttentionObligation extends AttentionObligation {
  /**
   * The reason the obligation was deferred, or `null` where it was not.
   */
  readonly deferredReason: null | string;
  readonly discharged: boolean;
  /**
   * The number of stops the obligation has held.
   */
  readonly holds: number;
  /**
   * The time the obligation was recorded, as an ISO timestamp, or an empty string for an
   * obligation stored before the time was kept.
   */
  readonly recordedAt: string;
}

/**
 * Defines the id of the obligation to defer and the reason for deferring it.
 */
export interface DeferAttentionObligationOptions {
  readonly id: string;
  readonly reason: string;
}

/**
 * Defines the branch and the session whose obligations are read, and the primary checkout whose
 * store holds them.
 */
export interface AttentionObligationsAtOptions {
  readonly branch: string;
  readonly primaryCheckoutRoot: string;
  readonly sessionId: string;
}

/**
 * Defines the part of the CI workflow's pull request trigger that the after-push reactions read.
 */
export interface ICiPullRequestTriggers {
  /**
   * Decides whether CI runs on a pull request based on the given branch.
   */
  runsOn(base: string): boolean;
}

/**
 * Defines an open pull request stacked on the pushed branch, with the feedback on it that the
 * stacked trigger's settings let a session address.
 */
export interface AfterPushStackedPullRequest {
  readonly feedback: readonly NoticedFeedbackGroup[];
  readonly isDraft: boolean;
  readonly number: number;
}

/**
 * Defines the pushed branch and the open pull requests stacked on it.
 */
export interface AfterPushStack {
  readonly branch: string;
  /**
   * The branch's head before the push, or `null` where the push's output did not show it.
   */
  readonly previousHead: null | string;
  /**
   * The pull requests stacked on the branch at any depth, each after the one it is based on.
   */
  readonly pullRequests: readonly AfterPushStackedPullRequest[];
}

/**
 * Defines the reaction to the stacked trigger, with the policy that called for it and the stack to
 * rebase.
 */
export interface StackedAfterPushReaction {
  readonly groups?: never;
  readonly policy: ActingAfterPushPolicy;
  readonly stack: AfterPushStack;
  readonly trigger: typeof AfterPushTrigger.Stacked;
}

/**
 * Defines the reaction to a single-policy trigger, with the policy that called for it.
 */
export interface SingleAfterPushReaction {
  readonly groups?: never;
  readonly policy: ActingAfterPushPolicy;
  readonly stack?: never;
  readonly trigger: SingleAfterPushTrigger;
}

/**
 * Defines the reaction to unanswered review feedback, carrying the groups of it to act on.
 */
export interface FeedbackAfterPushReaction {
  readonly groups: readonly NoticedFeedbackGroup[];
  readonly policy?: never;
  readonly stack?: never;
  readonly trigger: typeof AfterPushTrigger.Feedback;
}

/**
 * Defines one reaction a push to a pull request calls for.
 */
export type AfterPushReaction =
  | FeedbackAfterPushReaction
  | SingleAfterPushReaction
  | StackedAfterPushReaction;

/**
 * Defines the after-push policy each origin of review feedback takes.
 */
export type FeedbackPoliciesByOrigin = Readonly<Record<FeedbackOrigin, AfterPushPolicy>>;

/**
 * Defines the policy each single-policy after-push trigger takes.
 */
export type SinglePoliciesByTrigger = Readonly<Record<SingleAfterPushTrigger, AfterPushPolicy>>;

/**
 * Defines the policy each setting of the stacked after-push trigger takes.
 */
export type StackedPoliciesBySetting = Readonly<Record<StackedAfterPushSetting, AfterPushPolicy>>;

/**
 * Defines the two config files {@link PrWorkflowSettings.of} resolves.
 */
export interface PrWorkflowSettingsOptions {
  readonly committed: SettingsSource;
  readonly local: null | SettingsSource;
}

/**
 * Defines where {@link PrWorkflowSettings.load} reads the config from.
 */
export interface PrWorkflowSettingsLoadOptions {
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly mainCheckoutRoot: null | string;
  readonly root: string;
}

/**
 * Defines the resolved policies a {@link PrWorkflowSettings} holds.
 */
export interface PrWorkflowSettingsState {
  readonly feedbackPolicies: FeedbackPoliciesByOrigin;
  readonly rejected: readonly RejectedSetting[];
  readonly singlePolicies: SinglePoliciesByTrigger;
  readonly stackedPolicies: StackedPoliciesBySetting;
}

/**
 * Defines the policies one config file sets, with the settings it carried wrongly.
 */
export interface ParsedPrWorkflowSettings {
  readonly feedback: ReadonlyMap<FeedbackOrigin, AfterPushPolicy>;
  readonly rejected: readonly RejectedSetting[];
  readonly single: ReadonlyMap<SingleAfterPushTrigger, AfterPushPolicy>;
  readonly stacked: ReadonlyMap<StackedAfterPushSetting, AfterPushPolicy>;
}

/**
 * Defines the after-push policies a checkout runs under, as its committed config and a machine's
 * overrides resolve them.
 */
export interface IPrWorkflowSettings {
  readonly ciPolicy: AfterPushPolicy;
  readonly conflictsPolicy: AfterPushPolicy;
  readonly feedbackPolicies: FeedbackPoliciesByOrigin;
  feedbackPolicyOf(origin: FeedbackOrigin): AfterPushPolicy;
  readonly noticesFeedback: boolean;
  policyOf(trigger: SingleAfterPushTrigger): AfterPushPolicy;
  /**
   * Whether any trigger can call for a reaction to a push: an origin of feedback, a single-policy
   * trigger or the stacked trigger's rebase, set to a policy other than `never`.
   */
  readonly reactsAfterPush: boolean;
  readonly rejected: readonly RejectedSetting[];
  /**
   * The policy each origin of feedback takes on a pull request stacked on the pushed branch: the
   * stricter of that origin's own policy and the stacked trigger's `feedback` setting.
   */
  readonly stackedFeedbackPolicies: FeedbackPoliciesByOrigin;
  readonly stackedPolicies: StackedPoliciesBySetting;
  /**
   * Resolves the policy one setting of the stacked trigger takes.
   */
  stackedPolicyOf(setting: StackedAfterPushSetting): AfterPushPolicy;
}

/**
 * Defines what {@link PushedHeads.of} reads about how the push command ended, beside the output it
 * left.
 */
export interface PushedHeadsOptions {
  readonly commandFailed?: boolean;
}

/**
 * Defines the record of the feedback items a session has already been told of, by id.
 */
export interface ToldFeedback {
  tell(ids: readonly string[]): void;
  told(ids: readonly string[]): readonly string[];
}

/**
 * Defines the branch and session an {@link AttentionCheck} is scoped to, with the primary checkout
 * whose store it records in and the readers of the clock and the live sessions.
 */
export interface AttentionCheckAtOptions {
  readonly branch: string;
  readonly now: () => DateTime<true>;
  readonly primaryCheckoutRoot: string;
  readonly readLiveSessions: () => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly session: string;
}

/**
 * Defines what {@link AttentionCheck.check} reads a pull request's attention from: the cause, the
 * settings, and the git, GitHub and session readers.
 */
export interface AttentionCheckRunOptions {
  readonly cause: AttentionCause;
  readonly checkoutRoot: string;
  readonly ciTriggers: ICiPullRequestTriggers;
  readonly git: IPullRequestStatesCheckoutGit;
  readonly github: FeedbackInventorySource<Error> & IPullRequestStatesGitHub;
  readonly home: string;
  readonly pullRequest: number;
  readonly sessions: IPullRequestStatesSessions;
  readonly settings: IPrWorkflowSettings;
  readonly toldFeedback: ToldFeedback;
  readonly warn: (notice: string) => void;
}

/**
 * Defines what a state check has read about a pull request: its state and owner, the repository it
 * was located in, and the options the check ran under.
 */
export interface AttentionCheckReading {
  readonly located: LocatedPullRequestStates;
  readonly options: AttentionCheckRunOptions;
  readonly owner: null | string;
  readonly state: PullRequestState;
}

/**
 * Defines the errors an {@link AttentionCheck} returns: a failed read of the stored obligations, a
 * failed write to the coordination ledger, and a failed read of the pull request's state.
 */
export type AttentionCheckError =
  | AttentionObligationsFailedError
  | BranchCoordinationFailedError
  | LocatedPullRequestStatesError;

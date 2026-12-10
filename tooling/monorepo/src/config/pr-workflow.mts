import { FeedbackOrigin } from '../model/github/reviews/feedback/constants.mts';

/**
 * Defines the file name of the committed pull request workflow config.
 */
export const CommittedPrWorkflowConfigFile = 'pr-workflow.config.mts';

/**
 * Defines the file name of a machine's own override of the pull request workflow config.
 *
 * The file is never committed, and git gives a worktree only committed files, so a machine keeps it
 * in the main checkout alone.
 */
export const LocalPrWorkflowConfigFile = 'pr-workflow.config.local.mts';

/**
 * Defines the environment variable that names a local config file to read in place of the
 * machine's own.
 */
export const LocalPrWorkflowConfigEnvironmentVariable = 'PR_WORKFLOW_LOCAL_CONFIG';

/**
 * Defines the policies that decide how a session reacts when a push meets an after-push trigger.
 */
export const AfterPushPolicy = Object.freeze({
  Ask: 'ask',
  Auto: 'auto',
  Never: 'never',
} as const);

export type AfterPushPolicy = (typeof AfterPushPolicy)[keyof typeof AfterPushPolicy];

export const AfterPushPolicies = Object.values(AfterPushPolicy);

/**
 * Defines what a push to a pull request's branch can meet that calls for a reaction, on that pull
 * request or on the pull requests stacked on the branch, each set under the config's `afterPush`.
 */
export const AfterPushTrigger = Object.freeze({
  Ci: 'ci',
  Conflicts: 'conflicts',
  Feedback: 'feedback',
  Stacked: 'stacked',
} as const);

export type AfterPushTrigger = (typeof AfterPushTrigger)[keyof typeof AfterPushTrigger];

/**
 * Defines the after-push triggers that each take one policy, rather than one per origin of
 * feedback or one per setting of the stacked trigger.
 */
export type SingleAfterPushTrigger = Exclude<
  AfterPushTrigger,
  typeof AfterPushTrigger.Feedback | typeof AfterPushTrigger.Stacked
>;

export const FeedbackOrigins = Object.values(FeedbackOrigin);

/**
 * Defines the settings of the `stacked` after-push trigger, each taking a policy of its own: the
 * rebase of the pull requests stacked on the pushed branch, and the addressing of their feedback.
 */
export const StackedAfterPushSetting = Object.freeze({
  Feedback: 'feedback',
  Rebase: 'rebase',
} as const);

export type StackedAfterPushSetting =
  (typeof StackedAfterPushSetting)[keyof typeof StackedAfterPushSetting];

/**
 * Defines every setting of the `stacked` after-push trigger, as a list to iterate.
 */
export const StackedAfterPushSettings = Object.values(StackedAfterPushSetting);

/**
 * Defines how far each after-push policy lets a session act unasked, so the stricter of two
 * policies is the one of lower rank.
 */
export const AfterPushPolicyRanks = {
  [AfterPushPolicy.Ask]: 1,
  [AfterPushPolicy.Auto]: 2,
  [AfterPushPolicy.Never]: 0,
} as const satisfies Record<AfterPushPolicy, number>;

/**
 * Defines the policy each single-policy trigger takes where no config file sets one.
 *
 * The defaults are a product decision: CI on a pull request is watched without asking, and a
 * conflicting pull request is rebased only on a machine that opts in.
 */
export const DefaultAfterPushPolicies = {
  [AfterPushTrigger.Ci]: AfterPushPolicy.Auto,
  [AfterPushTrigger.Conflicts]: AfterPushPolicy.Never,
} as const satisfies Record<SingleAfterPushTrigger, AfterPushPolicy>;

/**
 * Defines the policy each setting of the `stacked` trigger takes where no config file sets one.
 *
 * The defaults are a product decision: the pull requests stacked on a pushed branch are rebased
 * only on a machine that opts in, and their feedback is left alone unless a machine opts it in too,
 * since each rebase pushes and a whole stack would otherwise start an addressing pass per pull
 * request.
 */
export const DefaultStackedPolicies = {
  [StackedAfterPushSetting.Feedback]: AfterPushPolicy.Never,
  [StackedAfterPushSetting.Rebase]: AfterPushPolicy.Never,
} as const satisfies Record<StackedAfterPushSetting, AfterPushPolicy>;

/**
 * Defines the policy each origin of feedback takes where no settings file sets one.
 *
 * The defaults are a product decision: a developer who has not heard of the setting is asked before
 * a push starts addressing their own notes or a self-review, and a peer's feedback is never touched
 * unasked.
 */
export const DefaultFeedbackPolicies = {
  [FeedbackOrigin.OwnNotes]: AfterPushPolicy.Ask,
  [FeedbackOrigin.PeerReview]: AfterPushPolicy.Never,
  [FeedbackOrigin.SelfReview]: AfterPushPolicy.Ask,
} as const satisfies Record<FeedbackOrigin, AfterPushPolicy>;

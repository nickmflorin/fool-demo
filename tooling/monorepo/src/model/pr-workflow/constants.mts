import type { ActingAfterPushPolicy } from './types.mts';
import type { SingleAfterPushTrigger } from '../../config/pr-workflow.mts';

import { AfterPushPolicy, AfterPushTrigger } from '../../config/pr-workflow.mts';
import { BaseConflict } from '../github/pull-requests/constants.mts';

/**
 * Defines the top-level keys the pull request workflow config takes.
 */
export const PrWorkflowSettingKey = Object.freeze({
  AfterPush: 'afterPush',
  Review: 'review',
} as const);

export type PrWorkflowSettingKey = (typeof PrWorkflowSettingKey)[keyof typeof PrWorkflowSettingKey];

/**
 * Defines whether a pull request merges cleanly into its base, as GitHub reports it, with `unknown`
 * where GitHub has not yet computed it.
 */
export const PullRequestMergeState = Object.freeze({
  Conflicting: 'conflicting',
  Mergeable: 'mergeable',
  Unknown: 'unknown',
} as const);

export type PullRequestMergeState =
  (typeof PullRequestMergeState)[keyof typeof PullRequestMergeState];

/**
 * Defines the place each trigger's reaction takes in the after-push notice, lowest first.
 */
export const AfterPushReactionRanks = {
  [AfterPushTrigger.Ci]: 2,
  [AfterPushTrigger.Conflicts]: 0,
  [AfterPushTrigger.Feedback]: 3,
  [AfterPushTrigger.Stacked]: 1,
} as const satisfies Record<AfterPushTrigger, number>;

/**
 * Defines the paragraph that opens the notice a session receives after a push that calls for a
 * reaction.
 */
export const AfterPushNoticeOpening =
  'This push calls for the reactions below, under `.rule-library/workflow/after-push.md`.';

/**
 * Defines the paragraph that closes the after-push notice.
 */
export const AfterPushNoticeClosing =
  'The rule decides the order of these reactions beside the work in progress, and the work in ' +
  'progress never stops for any of them.';

/**
 * Defines the words that open each trigger's paragraph in the after-push notice, ahead of the pull
 * request's number, or ahead of the pushed branch's name for the stacked trigger.
 */
export const AfterPushNoticeLeads = {
  [AfterPushTrigger.Ci]: 'This push went to pull request',
  [AfterPushTrigger.Conflicts]: 'This push went to pull request',
  [AfterPushTrigger.Feedback]: "This push went to the developer's own pull request",
  [AfterPushTrigger.Stacked]: 'This push went to branch',
} as const satisfies Record<AfterPushTrigger, string>;

/**
 * Defines the rest of a single-policy trigger's paragraph in the after-push notice, by trigger and
 * by the policy that called for the reaction.
 */
export const SingleAfterPushNoticeBodies = {
  [AfterPushTrigger.Ci]: {
    [AfterPushPolicy.Ask]:
      ', which is open and not a draft, and `ci` is `ask`. Ask the developer once whether to ' +
      'watch CI on it, and carry on with the work in progress meanwhile.',
    [AfterPushPolicy.Auto]:
      ', which is open and not a draft, and `ci` is `auto`. Unless the developer cancelled the ' +
      'watch on this pull request earlier in this session, start the watch in the background as ' +
      'the "Watch Started by a Push" section of `.claude/skills/pr-watching-ci/SKILL.md` sets ' +
      'out, tell the developer in one line that CI on the pull request is being watched and that ' +
      'typing `cancel` stops the watch, and carry on with the work in progress. Where a watch on ' +
      'this pull request is already running, it follows the new run and nothing is announced ' +
      'again.',
  },
  [AfterPushTrigger.Conflicts]: {
    [AfterPushPolicy.Ask]:
      ', which conflicts with its base or is behind it, and `conflicts` is `ask`. Ask the ' +
      'developer once whether to rebase it, and carry on with the work in progress meanwhile.',
    [AfterPushPolicy.Auto]:
      ', which conflicts with its base or is behind it, and `conflicts` is `auto`. Rebase it ' +
      'through "The Automatic Rebase" in `.claude/skills/pr-rebasing/SKILL.md`, at the point the ' +
      "rule's sequencing puts it.",
  },
} as const satisfies Record<SingleAfterPushTrigger, Record<ActingAfterPushPolicy, string>>;

/**
 * Defines the rest of the feedback paragraph in the after-push notice, which the groups of feedback
 * to act on follow.
 */
export const FeedbackAfterPushNoticeBody =
  ', which holds unanswered review feedback that `feedback` covers. Address each `auto` group ' +
  'beside the work in progress without asking, ask once for each `ask` group, and carry on with ' +
  'the work in progress. Do nothing more for feedback this session is already addressing. The ' +
  'groups to act on:';

/**
 * Defines the rest of the stacked trigger's opening sentence in the after-push notice, by the
 * policy that called for the reaction.
 */
export const StackedAfterPushNoticeBodies = {
  [AfterPushPolicy.Ask]:
    ', which has open pull requests stacked on it, and `stacked.rebase` is `ask`. Ask the ' +
    'developer once whether to rebase the stack, and carry on with the work in progress ' +
    'meanwhile. On a yes, rebase the stack bottom-up through "A Stack Under the Automatic ' +
    'Rebase" in `.claude/skills/pr-rebasing/SKILL.md`, with the replay script\'s `--stacked` ' +
    "flag, at the point the rule's sequencing puts it.",
  [AfterPushPolicy.Auto]:
    ', which has open pull requests stacked on it, and `stacked.rebase` is `auto`. Rebase the ' +
    'stack bottom-up through "A Stack Under the Automatic Rebase" in ' +
    "`.claude/skills/pr-rebasing/SKILL.md`, with the replay script's `--stacked` flag, at the " +
    "point the rule's sequencing puts it.",
} as const satisfies Record<ActingAfterPushPolicy, string>;

/**
 * Defines the terms a stack's rebase runs under in the after-push notice, ahead of the list of the
 * stacked pull requests.
 *
 * The rebase pushes start no CI watch, CI fix or feedback pass of their own by a product decision,
 * since over a whole stack each of those would fan out into one per pull request.
 */
export const StackedAfterPushRebaseTerms =
  'Each pull request above the lowest takes as `--old-base` the head its base had before ' +
  "that base's own rebase. The rebase pushes are made only by the replay script or a " +
  '`pr-writer` agent, and they start no CI watch, no CI fix and no feedback pass on the ' +
  'stacked pull requests, apart from the feedback `stacked.feedback` opts in below. The ' +
  'stacked pull requests, bottom-up:';

/**
 * Defines a ref update line of the summary `git push` prints, capturing the branch's head before
 * the push and the branch's name.
 *
 * The line's shape is git's own: a forced update opens on `+` and separates the two heads with
 * three dots rather than two.
 */
export const PushRefUpdatePattern =
  /^\s*\+?\s*([0-9a-f]{7,40})\.{2,3}[0-9a-f]{7,40}\s+\S+\s+->\s+(?:refs\/heads\/)?(\S+)/gmu;

/**
 * Defines a ref update line of the summary `git push` prints for a ref the push applied, capturing
 * the branch's name.
 *
 * Git prints an applied update in one of three shapes: a fast-forward (` old..new`), a forced
 * update (`+ old...new (forced update)`) or a new branch (`* [new branch]`).
 */
export const PushAppliedRefPattern =
  /^\s*\+?\s*(?:[0-9a-f]{7,40}\.{2,3}[0-9a-f]{7,40}|\*\s*\[new branch\])\s+\S+\s+->\s+(?:refs\/heads\/)?(\S+)/gmu;

/**
 * Defines any ref line of the summary `git push` prints, applied or not.
 *
 * Git prints a ref the push did not apply, rejected or already up to date, on a line of its own
 * that opens on `!` or `=`.
 */
export const PushRefLinePattern = /^.*\s->\s.*$/mu;

/**
 * Defines the lines `git push` prints when it refuses a push or one of its refs.
 *
 * A push a pre-push hook refuses prints no ref line at all, only `error: failed to push`.
 */
export const PushFailurePattern = /^(?:\s*!\s+\[|error: failed to push)/mu;

/**
 * Defines the words that open a stacked pull request's feedback sentence in the after-push notice,
 * ahead of its number.
 */
export const StackedFeedbackAfterPushNoticeLead = 'Stacked pull request';

/**
 * Defines the rest of a stacked pull request's feedback sentence in the after-push notice, which
 * the groups of its feedback to act on follow.
 */
export const StackedFeedbackAfterPushNoticeBody =
  ' holds unanswered review feedback that `stacked.feedback` opts in. Address each `auto` ' +
  'group beside the work in progress without asking, ask once for each `ask` group, and do ' +
  'nothing more for feedback this session is already addressing. The groups to act on:';

/**
 * Defines the events that lead a session to decide what a pull request calls for.
 */
export const AttentionCause = Object.freeze({
  AgentReturn: 'agent-return',
  Commit: 'commit',
  Post: 'post',
  Prompt: 'prompt',
  Push: 'push',
  SessionStart: 'session-start',
  Tick: 'tick',
} as const);

export type AttentionCause = (typeof AttentionCause)[keyof typeof AttentionCause];

/**
 * Defines the paragraph that opens the attention notice, by the cause it is rendered for.
 */
export const AttentionCauseOpenings = {
  [AttentionCause.AgentReturn]:
    'An agent returned, and the pull request calls for the reactions below, under ' +
    '`.rule-library/workflow/after-push.md`.',
  [AttentionCause.Commit]:
    'This commit left the pull request calling for the reactions below, under ' +
    '`.rule-library/workflow/after-push.md`.',
  [AttentionCause.Post]:
    'This post left the pull request calling for the reactions below, under ' +
    '`.rule-library/workflow/after-push.md`.',
  [AttentionCause.Prompt]:
    'The pull request calls for the reactions below, under `.rule-library/workflow/after-push.md`.',
  [AttentionCause.Push]: AfterPushNoticeOpening,
  [AttentionCause.SessionStart]:
    'This session started on a pull request that calls for the reactions below, under ' +
    '`.rule-library/workflow/after-push.md`.',
  [AttentionCause.Tick]:
    'The pull request calls for the reactions below, under `.rule-library/workflow/after-push.md`.',
} as const satisfies Record<AttentionCause, string>;

/**
 * Defines the kinds of step a pull request's attention calls for.
 */
export const AttentionStepKind = Object.freeze({
  Address: 'address',
  CiFix: 'ci-fix',
  Rebase: 'rebase',
  Restack: 'restack',
  Triage: 'triage',
} as const);

export type AttentionStepKind = (typeof AttentionStepKind)[keyof typeof AttentionStepKind];

/**
 * Defines the place each kind of step takes in the order the steps run, lowest first.
 */
export const AttentionStepRanks = {
  [AttentionStepKind.Address]: 3,
  [AttentionStepKind.CiFix]: 4,
  [AttentionStepKind.Rebase]: 0,
  [AttentionStepKind.Restack]: 2,
  [AttentionStepKind.Triage]: 1,
} as const satisfies Record<AttentionStepKind, number>;

/**
 * Defines whether each kind of step runs beside the others rather than alone.
 */
export const AttentionStepParallelism = {
  [AttentionStepKind.Address]: true,
  [AttentionStepKind.CiFix]: true,
  [AttentionStepKind.Rebase]: false,
  [AttentionStepKind.Restack]: false,
  [AttentionStepKind.Triage]: true,
} as const satisfies Record<AttentionStepKind, boolean>;

/**
 * Defines the kinds of step that leave an obligation on the session.
 */
export const AttentionObligationKind = Object.freeze({
  Rebase: 'rebase',
  Restack: 'restack',
} as const);

export type AttentionObligationKind =
  (typeof AttentionObligationKind)[keyof typeof AttentionObligationKind];

/**
 * Defines the obligation each kind of step leaves on the session, where it leaves one.
 */
export const AttentionStepObligationKinds = {
  [AttentionStepKind.Address]: null,
  [AttentionStepKind.CiFix]: null,
  [AttentionStepKind.Rebase]: AttentionObligationKind.Rebase,
  [AttentionStepKind.Restack]: AttentionObligationKind.Restack,
  [AttentionStepKind.Triage]: null,
} as const satisfies Record<AttentionStepKind, AttentionObligationKind | null>;

/**
 * Defines the grounds on which reading or changing the stored obligations fails.
 */
export const AttentionObligationFailureReason = Object.freeze({
  InvalidReason: 'invalid-reason',
  InvalidSessionId: 'invalid-session-id',
  UnknownObligation: 'unknown-obligation',
  Unreadable: 'unreadable',
  Unwritable: 'unwritable',
} as const);

export type AttentionObligationFailureReason =
  (typeof AttentionObligationFailureReason)[keyof typeof AttentionObligationFailureReason];

export const AttentionObligationsDirectoryName = 'attention-obligations';

export const AttentionObligationsFileExtension = '.json';

export const AttentionOwnerNoticeLead = 'Pull request';

export const AttentionOwnerNoticeOwnerLead = ' is owned by session ';

export const AttentionOwnerNoticeBody =
  ', which acts on its rebase, CI and feedback, so this session acts on none of them. To bring ' +
  "this session's work into the pull request, run ";

export const AttentionUnknownConflictLead =
  "The pull request's conflict with its base could not be read, and it is not taken as clean. " +
  'Read it again in ';

export const AttentionUnknownConflictClosing = ' minutes.';

/**
 * Defines the command that brings a session's work into a pull request another session owns.
 */
export const AttentionIntegrateCommand = 'yarn workspace @tooling/agents sessions:rescue';

/**
 * Defines the argument that names the asking session, which the rescue command rejects a call
 * without. The shell fills in the id, so the notice carries it unexpanded.
 */
export const AttentionIntegrateSessionArgument = '--session "$CLAUDE_CODE_SESSION_ID"';

/**
 * Defines the words that open the notice of events other sessions recorded on a branch, ahead of
 * the branch's name.
 */
export const AttentionLedgerNoticeLead = 'Other sessions recorded these events on branch';

/**
 * Defines the words that say whether a step runs beside the others or alone, by whether it runs in
 * parallel.
 */
export const AttentionStepRunWords = {
  false: 'alone',
  true: 'beside the others',
} as const satisfies Record<`${boolean}`, string>;

/**
 * Defines the word a step line prints in place of a policy for a step no policy gates.
 */
export const AttentionStepUngatedWord = 'none';

/**
 * Defines the merge state each conflict with the base is read as.
 */
export const PullRequestMergeStatesByConflict = {
  [BaseConflict.Clean]: PullRequestMergeState.Mergeable,
  [BaseConflict.Conflicting]: PullRequestMergeState.Conflicting,
  [BaseConflict.Unknown]: PullRequestMergeState.Unknown,
} as const satisfies Record<BaseConflict, PullRequestMergeState>;

/**
 * Defines the name of the workflow whose runs a base branch's health is judged by.
 */
export const CiWorkflowName = 'CI';

/**
 * Defines the name of one of the status checks that the repository's ruleset requires before a pull
 * request merges.
 */
export const RequiredCheckName = 'ci-success';

/**
 * Defines the number of seconds between polls while a pull request's CI is watched.
 */
export const WatchPollSeconds = 15;

/**
 * Defines the default number of minutes allowed for watching a pull request's CI.
 */
export const WatchBudgetMinutes = 90;

/**
 * Defines the default number of minutes allowed for waiting until no check of a pull request is
 * still running.
 */
export const CheckWaitBudgetMinutes = 15;

/**
 * Defines the steps of `pr-landing` that a merge hold can point at.
 */
export const LandingStep = {
  Address: 'address',
  Ask: 'ask',
  Merge: 'merge',
  Rebase: 'rebase',
  Reread: 'reread',
  Settle: 'settle',
  Stop: 'stop',
  Wait: 'wait',
  Watch: 'watch',
} as const;

export type LandingStep = (typeof LandingStep)[keyof typeof LandingStep];

/**
 * Defines the kinds of hold that can stand between a pull request and its merge.
 */
export const MergeHoldKinds = [
  'not-open',
  'draft',
  'unanswered-feedback',
  'unreplied-own-threads',
  'pending-notes',
  'base-ci-failing',
  'conflicting',
  'mergeability-unknown',
  'ci-missing',
  'ci-pending',
  'ci-failing',
  'check-failing',
  'check-pending',
  'review-required',
  'changes-requested',
  'waiting-on',
] as const;

/**
 * Defines one kind of merge hold, as {@link MergeHoldKinds} lists them.
 */
export type MergeHoldKind = (typeof MergeHoldKinds)[number];

/**
 * Defines the kinds of merge hold that a pull request's review feedback raises.
 */
export const FeedbackHoldKinds = [
  'unanswered-feedback',
  'unreplied-own-threads',
  'pending-notes',
] as const satisfies readonly MergeHoldKind[];

/**
 * Defines, for each kind of merge hold, what clears it and the {@link LandingStep} taken next.
 */
export const MergeHolds = {
  'base-ci-failing': {
    clearedBy: 'a passing CI run on the base',
    step: LandingStep.Stop,
  },
  'changes-requested': {
    clearedBy: "the reviewer's approval, a dismissal, or the developer's yes under `--admin`",
    step: LandingStep.Ask,
  },
  'check-failing': {
    clearedBy: 'a passing run of the check',
    step: LandingStep.Stop,
  },
  'check-pending': {
    clearedBy: 'the check concluding within the wait budget, then another read of the gate',
    step: LandingStep.Settle,
  },
  'ci-failing': {
    clearedBy: 'a fix and a passing run, through pr-watching-ci',
    step: LandingStep.Watch,
  },
  'ci-missing': {
    clearedBy: 'a CI run on the head',
    step: LandingStep.Watch,
  },
  'ci-pending': {
    clearedBy: 'the run concluding',
    step: LandingStep.Watch,
  },
  conflicting: {
    clearedBy: 'a rebase onto the base, through pr-rebasing',
    step: LandingStep.Rebase,
  },
  draft: {
    clearedBy: 'marking it ready for review',
    step: LandingStep.Stop,
  },
  'mergeability-unknown': {
    clearedBy: 'reading the gate again',
    step: LandingStep.Reread,
  },
  'not-open': {
    clearedBy: 'nothing: there is no pull request to merge',
    step: LandingStep.Stop,
  },
  'pending-notes': {
    clearedBy:
      'applying each note, or submitting or discarding the pending review, through pr-addressing',
    step: LandingStep.Address,
  },
  'review-required': {
    clearedBy: 'an approval, or `--admin` where the developer gives it',
    step: LandingStep.Stop,
  },
  'unanswered-feedback': {
    clearedBy: 'a reply on each item, through pr-addressing',
    step: LandingStep.Address,
  },
  'unreplied-own-threads': {
    clearedBy: 'a reply on each thread, through pr-addressing',
    step: LandingStep.Address,
  },
  'waiting-on': {
    clearedBy: 'the named pull request merging or closing',
    step: LandingStep.Wait,
  },
} as const satisfies Record<
  MergeHoldKind,
  { readonly clearedBy: string; readonly step: LandingStep }
>;

/**
 * Defines the kinds of event the CI watch prints.
 */
export const WatchEventKind = {
  BaseMoved: 'base-moved',
  Conflicts: 'conflicts',
  FailingJob: 'failing-job',
  Mergeable: 'mergeable',
  NewFeedback: 'new-feedback',
  NewHead: 'new-head',
  RequiredCheck: 'required-check',
  State: 'state',
} as const;

export type WatchEventKind = (typeof WatchEventKind)[keyof typeof WatchEventKind];

/**
 * Defines the verdicts a re-review report can give on a pull request that was reviewed before.
 */
export const ReReviewVerdicts = [
  'ready',
  'partial',
  'pushed-unanswered',
  'waiting',
  'own-commits',
] as const;

/**
 * Defines one verdict of {@link ReReviewVerdicts}.
 */
export type ReReviewVerdict = (typeof ReReviewVerdicts)[number];

/**
 * Defines the words a re-review report writes for each verdict.
 */
export const ReReviewVerdictLabels = {
  'own-commits': 'only your own commits since the review',
  partial: 'partly answered',
  'pushed-unanswered': 'pushed without answering',
  ready: 'needs re-review',
  waiting: 'waiting on the author',
} as const satisfies Record<ReReviewVerdict, string>;

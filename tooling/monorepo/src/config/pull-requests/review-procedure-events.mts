/**
 * Defines what the review procedure log records of a `pr-reviewing` review, one line per event, in
 * the order the session's calls made them.
 *
 * The event `reviewer-reported` is recorded apart from `reviewer` because a launch proves nothing:
 * an agent can end on a rate limit, a crash or a stop without having reported.
 */
export const ReviewProcedureEvent = Object.freeze({
  Captured: 'captured',
  CaptureOpen: 'capture-open',
  /**
   * A review's preparation that stopped on a corpus past its ceiling.
   */
  CeilingReached: 'ceiling-reached',
  /**
   * A review's preparation that found the review has to run in another checkout: the session sits
   * in the branch's worktree, or the round changes the bundler.
   */
  CheckoutElsewhere: 'checkout-elsewhere',
  /**
   * The posting of the conversation comment that claims a pull request for a peer review.
   */
  Claimed: 'claimed',
  /**
   * A pull request's review claim recorded as skipped, with the reason it was skipped.
   */
  ClaimSkipped: 'claim-skipped',
  Closed: 'closed',
  CodeReview: 'code-review',
  Composed: 'composed',
  /**
   * The coverage check passing for the rules a pull request's reviewers were handed.
   *
   * A reviewer can skip some of its rule chunk files, so neither its launch nor its report shows
   * that it read the rules.
   */
  CorpusCovered: 'corpus-covered',
  /**
   * A resumed review carrying over the defects part of the stopped review it resumes.
   */
  DefectsCarried: 'defects-carried',
  DiffRead: 'diff-read',
  Discarded: 'discarded',
  /**
   * A review's preparation that found an earlier round of the reviewing user's on the pull request.
   */
  EarlierRound: 'earlier-round',
  Held: 'held',
  /**
   * A resumed review carrying over the lead reviewer's report of the stopped review it resumes.
   */
  LeadCarried: 'lead-carried',
  /**
   * A classification of a pull request's changed files that left the main reader no file to read
   * and the test reviewer due.
   */
  MainListEmpty: 'main-list-empty',
  /**
   * A classification of a pull request's changed files that left no reader due: no check that runs
   * has a file to read.
   */
  NoReaderDue: 'no-reader-due',
  /**
   * A review's preparation that found the reviewing user's pending review standing on the pull
   * request.
   */
  PendingReview: 'pending-review',
  /**
   * A classification of a pull request's changed files that left the main reader files to read.
   */
  ReadersDue: 'readers-due',
  Refuter: 'refuter',
  /**
   * The resumption of a pull request's stopped review, naming the session its readers ran in.
   */
  Resumed: 'resumed',
  Reviewer: 'reviewer',
  ReviewerFailed: 'reviewer-failed',
  ReviewerReported: 'reviewer-reported',
  /**
   * A pull request's review that stopped before it finished, with the cause of the stop.
   */
  ReviewStopped: 'review-stopped',
  /**
   * The launch of a reviewer that reads one slice of a sliced rule corpus beside `pr-reviewer`.
   */
  RuleReviewer: 'rule-reviewer',
  Started: 'started',
  StepRefused: 'step-refused',
  /**
   * The posting of the conversation comment that tells a pull request its review stopped and
   * posted no review.
   */
  StopNoticed: 'stop-noticed',
} as const);

export type ReviewProcedureEvent = (typeof ReviewProcedureEvent)[keyof typeof ReviewProcedureEvent];

/**
 * Defines the review procedure events the log can record from the event alone, with no detail and
 * no pull request beside it.
 */
export type PlainReviewProcedureEvent = Exclude<
  ReviewProcedureEvent,
  | typeof ReviewProcedureEvent.CaptureOpen
  | typeof ReviewProcedureEvent.Claimed
  | typeof ReviewProcedureEvent.ClaimSkipped
  | typeof ReviewProcedureEvent.Composed
  | typeof ReviewProcedureEvent.CorpusCovered
  | typeof ReviewProcedureEvent.DefectsCarried
  | typeof ReviewProcedureEvent.LeadCarried
  | typeof ReviewProcedureEvent.Resumed
  | typeof ReviewProcedureEvent.ReviewStopped
  | typeof ReviewProcedureEvent.StopNoticed
>;

/**
 * Defines the steps a review with a reader due must settle before a stop closes it rather than
 * holds it.
 */
export const RequiredReviewSteps = Object.freeze([
  ReviewProcedureEvent.Claimed,
  ReviewProcedureEvent.Reviewer,
  ReviewProcedureEvent.CorpusCovered,
  ReviewProcedureEvent.Composed,
  ReviewProcedureEvent.CodeReview,
] as const);

/**
 * Defines one step a review must settle before a stop closes it rather than holds it.
 */
export type RequiredReviewStep = (typeof RequiredReviewSteps)[number];

/**
 * Defines the part each review procedure event plays in the log: whether its record opens a review,
 * and what it counts for in the log's verdicts on a review and on a capture.
 */
export const ReviewProcedureEventRoles = Object.freeze({
  [ReviewProcedureEvent.Captured]: {
    countsAsStep: false,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.CaptureOpen]: {
    countsAsStep: false,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.CeilingReached]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.CheckoutElsewhere]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.Claimed]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: true,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: true,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.ClaimSkipped]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: true,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: true,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.Closed]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.CodeReview]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: true,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.Composed]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: true,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.CorpusCovered]: {
    countsAsStep: true,
    coversCorpus: true,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.DefectsCarried]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: true,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.DiffRead]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: true,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.Discarded]: {
    countsAsStep: false,
    coversCorpus: false,
    endsCapture: true,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.EarlierRound]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.Held]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: true,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.LeadCarried]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: true,
    showsReaderDue: true,
  },
  [ReviewProcedureEvent.MainListEmpty]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: true,
  },
  [ReviewProcedureEvent.NoReaderDue]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.PendingReview]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.ReadersDue]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: true,
  },
  [ReviewProcedureEvent.Refuter]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.Resumed]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: true,
    reachesReviewSteps: true,
    releasesHold: false,
    settlesClaim: true,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: true,
  },
  [ReviewProcedureEvent.Reviewer]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: true,
    opensReview: true,
    reachesReviewSteps: true,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: true,
    showsReaderDue: true,
  },
  [ReviewProcedureEvent.ReviewerFailed]: {
    countsAsStep: false,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.ReviewerReported]: {
    countsAsStep: false,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.ReviewStopped]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: true,
  },
  [ReviewProcedureEvent.RuleReviewer]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: true,
    opensReview: true,
    reachesReviewSteps: true,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: true,
  },
  [ReviewProcedureEvent.Started]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: true,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.StepRefused]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: true,
    settlesReviewer: false,
    showsReaderDue: false,
  },
  [ReviewProcedureEvent.StopNoticed]: {
    countsAsStep: true,
    coversCorpus: false,
    endsCapture: false,
    launchesReviewer: false,
    opensReview: false,
    reachesReviewSteps: false,
    releasesHold: false,
    settlesClaim: false,
    settlesDefects: false,
    settlesReviewer: false,
    showsReaderDue: false,
  },
} as const satisfies Record<
  ReviewProcedureEvent,
  {
    readonly countsAsStep: boolean;
    readonly coversCorpus: boolean;
    readonly endsCapture: boolean;
    readonly launchesReviewer: boolean;
    /**
     * The mark of an event whose record first records the review's start where no review is in
     * progress.
     */
    readonly opensReview: boolean;
    readonly reachesReviewSteps: boolean;
    readonly releasesHold: boolean;
    /**
     * The mark of an event that counts as a pull request's review claim, posted or skipped.
     */
    readonly settlesClaim: boolean;
    readonly settlesDefects: boolean;
    /**
     * The mark of an event that counts as the review's lead reviewer, launched or carried over from
     * the stopped review it resumes.
     */
    readonly settlesReviewer: boolean;
    /**
     * The mark of an event that proves a reader was due, whose record keeps a stop from closing the
     * review early as one with no reader due.
     */
    readonly showsReaderDue: boolean;
  }
>);

export type ReviewProcedureEventRole =
  (typeof ReviewProcedureEventRoles)[keyof typeof ReviewProcedureEventRoles];

/**
 * Defines one entry of the review procedure log: its event, and the pull request it names where it
 * names one.
 */
export interface ReviewProcedureRecord {
  readonly event: ReviewProcedureEvent;
  readonly pullRequest: null | number;
}

/**
 * Defines the body of the conversation comment that claims a pull request for a peer review.
 */
export const ReviewClaimCommentBody = '/reviewing';

/**
 * Defines the sentence a stopped review's notice comment opens on.
 */
export const ReviewStopNoticeOpening =
  'The review of this pull request stopped before it finished, and no review was posted.';

/**
 * Defines the name of the script that stops a review.
 */
export const ReviewStopCommandName = 'pr-reviewing:stop-review';

/**
 * Defines the name of the script that resumes a stopped review.
 */
export const ResumeReviewCommandName = 'pr-reviewing:resume-review';

/**
 * Defines the command that posts a stopped review's notice as a conversation comment.
 */
export const ReviewStopNoticePostCommand = 'yarn workspace @tooling/agents pr-feedback comment';

/**
 * Defines the conditional references of the `pr-reviewing` skill, each of which a review reads only
 * where its condition held.
 */
export const ReviewReference = Object.freeze({
  Ceilings: 'ceilings',
  CheckoutChoice: 'checkout-choice',
  EarlierComments: 'earlier-comments',
  ReReviewRound: 're-review-round',
} as const);

export type ReviewReference = (typeof ReviewReference)[keyof typeof ReviewReference];

/**
 * Defines where each conditional reference of the `pr-reviewing` skill sits, and the condition
 * under which a review has to read it in full.
 */
export const ReviewReferences = Object.freeze({
  [ReviewReference.Ceilings]: {
    condition:
      'the bundler refused a plan or a diff, or a launch failed (Step 1a, _A Review Has a ' +
      'Ceiling on Its Size_)',
    path: '.claude/skills/pr-reviewing/references/ceilings.md',
  },
  [ReviewReference.CheckoutChoice]: {
    condition:
      'the review ran in a checkout other than the one it started in, or the session sat in the ' +
      "branch's worktree (Steps 1a and 1c)",
    path: '.claude/skills/pr-reviewing/references/checkout-choice.md',
  },
  [ReviewReference.EarlierComments]: {
    condition:
      "Step 3.6's inventory holds a comment: the developer's pending review stands, or a notes " +
      'file was written',
    path: '.claude/skills/pr-reviewing/references/earlier-comments.md',
  },
  [ReviewReference.ReReviewRound]: {
    condition:
      "Step 1d found an earlier round of the reviewing user's or their pending review, or a " +
      'notes file was written',
    path: '.claude/skills/pr-reviewing/references/re-review-round.md',
  },
} as const satisfies Record<
  ReviewReference,
  {
    readonly condition: string;
    readonly path: `.claude/skills/pr-reviewing/references/${ReviewReference}.md`;
  }
>);

/**
 * Defines the reasons a pull request's review claim can be recorded as skipped.
 */
export const ReviewClaimSkipReason = Object.freeze({
  BotViewer: 'bot-viewer',
  ChipPresent: 'chip-present',
  NotOpen: 'not-open',
  PostFailed: 'post-failed',
  SelfMode: 'self-mode',
  SessionHeld: 'session-held',
} as const);

export type ReviewClaimSkipReason =
  (typeof ReviewClaimSkipReason)[keyof typeof ReviewClaimSkipReason];

export const ReviewerLaunchPullRequestPattern = /^\s*Pull request: #(\d+)\b/;

/**
 * Defines each built-in review skill whose call opens a capture, and whether it still opens one
 * while a `pr-reviewing` review is in progress.
 */
export const CapturingBuiltInReviewSkills = Object.freeze({
  'code-review': { opensInReview: false },
  'security-review': { opensInReview: true },
} as const satisfies Record<string, { readonly opensInReview: boolean }>);

/**
 * Defines the name of a built-in review skill whose call opens a capture.
 */
export type CapturingBuiltInReviewSkill = keyof typeof CapturingBuiltInReviewSkills;

/**
 * Defines the options of a built-in review skill that take a value.
 *
 * The built-in `/code-review` documents `--max-findings <n>` as its one option taking a value, and
 * its `--comment`, `--fix`, `--post` and `--no-post` take none.
 */
export const BuiltInReviewValuedOptions = Object.freeze(['--max-findings'] as const);

import type { ReviewCheckCell } from './types.mts';

/**
 * Defines the checks a review runs over a pull request's changed files.
 */
export const ReviewCheck = Object.freeze({
  Correctness: 'correctness',
  Lenses: 'lenses',
  Rules: 'rules',
} as const);

export type ReviewCheck = (typeof ReviewCheck)[keyof typeof ReviewCheck];

/**
 * Defines the review checks in the order a summary, a prompt and an error name them.
 */
export const ReviewChecks = Object.freeze([
  ReviewCheck.Rules,
  ReviewCheck.Lenses,
  ReviewCheck.Correctness,
] as const satisfies readonly ReviewCheck[]);

/**
 * Defines the check options one pull request of a run may set over the run's own value, in the
 * order a summary names them.
 */
export const ReviewCheckChoiceFlags = Object.freeze([
  'checks',
  'tests',
  'lenses',
  'refutation',
] as const);

/**
 * Defines which of a pull request's changed test files a review check reads.
 */
export const TestScope = Object.freeze({
  All: 'all',
  None: 'none',
  Triggered: 'triggered',
} as const);

export type TestScope = (typeof TestScope)[keyof typeof TestScope];

/**
 * Defines the test scopes from the narrowest to the widest, the order an error and a usage line
 * name them in.
 */
export const TestScopes = Object.freeze([
  TestScope.None,
  TestScope.Triggered,
  TestScope.All,
] as const satisfies readonly TestScope[]);

/**
 * Defines whether a review's lenses run in the reviewer's own pass or each in an agent of its own.
 */
export const LensesMode = Object.freeze({ Agents: 'agents', Inline: 'inline' } as const);

export type LensesMode = (typeof LensesMode)[keyof typeof LensesMode];

/**
 * Defines the lenses modes in the order an error and a usage line name them.
 */
export const LensesModes = Object.freeze([
  LensesMode.Inline,
  LensesMode.Agents,
] as const satisfies readonly LensesMode[]);

/**
 * Defines how reviews of several pull requests run at once, as a review config or a request names
 * it.
 */
export const ReviewParallelMode = Object.freeze({
  /**
   * One orchestrating subagent per pull request.
   */
  Agents: 'agents',
  /**
   * The agents shape where every review's agent and readers fit the subagent cap at once, and the
   * pool shape otherwise. It never chooses sessions, which run a review only under the sessions
   * mode.
   */
  Auto: 'auto',
  /**
   * One pool of readers, launched by the calling session.
   */
  Pool: 'pool',
  /**
   * One background session per pull request.
   */
  Sessions: 'sessions',
} as const);

export type ReviewParallelMode = (typeof ReviewParallelMode)[keyof typeof ReviewParallelMode];

/**
 * Defines the value a review setting holds where the developer chooses it for each review.
 */
export const ReviewSettingAsk = 'ask';

/**
 * Defines the kinds of setting a review check carries.
 */
export const ReviewCheckCellKind = Object.freeze({
  Mode: 'mode',
  Run: 'run',
  Tests: 'tests',
  Value: 'value',
} as const);

export type ReviewCheckCellKind = (typeof ReviewCheckCellKind)[keyof typeof ReviewCheckCellKind];

/**
 * Defines the name the refutation setting takes where a setting is named by its check.
 */
export const RefutationSetting = 'refutation';

/**
 * Defines the closing sentence of the refusal printed where the review config leaves settings to be
 * chosen and no flag answers them.
 */
export const AnswerEachCellSentence = 'Pass the flag that answers each, or --fall-back.';

/**
 * Defines the command-line flag that answers each kind of review check setting.
 */
export const ReviewCheckCellFlags = Object.freeze({
  [ReviewCheckCellKind.Mode]: '--lenses',
  [ReviewCheckCellKind.Run]: '--checks',
  [ReviewCheckCellKind.Tests]: '--tests',
  [ReviewCheckCellKind.Value]: '--refutation',
} as const satisfies Record<ReviewCheckCellKind, `--${string}`>);

/**
 * Defines the name of the file that stores a review's resolved checks, with the settings that took
 * their fallback value.
 */
export const ReviewCheckGridFileName = 'checks.json';

/**
 * Defines the effort a review gives its correctness check, one of which leaves the check out.
 */
export const CorrectnessEffort = Object.freeze({
  High: 'high',
  Low: 'low',
  Medium: 'medium',
  Skipped: 'skipped',
} as const);

export type CorrectnessEffort = (typeof CorrectnessEffort)[keyof typeof CorrectnessEffort];

/**
 * Defines the kinds of content a production file of a review holds, which choose the correctness
 * effort its main list takes.
 */
export const ReviewedFileContent = Object.freeze({ Code: 'code', Prose: 'prose' } as const);

export type ReviewedFileContent = (typeof ReviewedFileContent)[keyof typeof ReviewedFileContent];

/**
 * Defines every setting of the review checks that a config may leave to be chosen for each review.
 */
export const ReviewCheckCells: readonly ReviewCheckCell[] = Object.freeze([
  ...ReviewChecks.flatMap(
    check =>
      [
        { cell: ReviewCheckCellKind.Run, check },
        { cell: ReviewCheckCellKind.Tests, check },
      ] as const,
  ),
  { cell: ReviewCheckCellKind.Mode, check: ReviewCheck.Lenses },
  { cell: ReviewCheckCellKind.Value, check: RefutationSetting },
]);

import type { CheckPosture, CheckTool, CheckTrigger } from '@tooling/monorepo/config/checks';
import { isGitTrigger } from '@tooling/monorepo/model/checks';

/**
 * Defines the checks that judge one file at a time: the five a session trigger admits, and the
 * type-aware ESLint configuration a commit may run in place of the type-free one.
 */
export type FileCheck = Extract<
  CheckTool,
  | typeof CheckTool.Cspell
  | typeof CheckTool.Eslint
  | typeof CheckTool.EslintTyped
  | typeof CheckTool.Jsdoc
  | typeof CheckTool.Prettier
  | typeof CheckTool.RuleDiff
>;

/**
 * Defines one checker's invocation: the files it is handed, in one checkout, at one trigger, with
 * the posture the schedule set for that cell.
 */
export interface CheckRun {
  /**
   * Each file's blob from before any checker rewrote it, keyed by repository-relative path, and
   * absent where no blobs were read.
   */
  readonly blobsBeforeRewrite?: ReadonlyMap<string, string>;
  /**
   * The absolute paths the checker is handed, every one inside `root`.
   */
  readonly files: readonly string[];
  /**
   * The checkout the hook was launched from, where a binary resolves when the checkout being
   * checked carries none.
   */
  readonly launchRoot: string;
  readonly posture: Exclude<CheckPosture, typeof CheckPosture.Off>;
  /**
   * The absolute root of the checkout the files sit in, which is where the checker runs.
   */
  readonly root: string;
  readonly trigger: CheckTrigger;
}

/**
 * Defines what one checker found and did.
 */
export interface CheckOutcome {
  /**
   * The problems the agent has to resolve, which hold the turn where the posture says so.
   */
  readonly findings: readonly string[];
  /**
   * The procedure the agent follows for the findings, or the empty string where none applies.
   */
  readonly guidance: string;
  /**
   * Anything else worth saying, such as a checker that could not run, which never holds the turn.
   */
  readonly notes: readonly string[];
  /**
   * The files the checker judged and left with no finding, as absolute paths, which are what the
   * ledger may record as passing; a file it skipped, could not read, or left a finding in is never
   * among them.
   */
  readonly passed: readonly string[];
  /**
   * The rewritten files whose rewrite may have changed a declaration's type, which are never
   * recorded as the fixer's; none where the checker changes no type.
   */
  readonly retyped?: readonly string[];
  /**
   * The files the checker changed, reported so the next diff is explained.
   */
  readonly rewrote: readonly string[];
  /**
   * The files the checker was handed and could not check, as absolute paths, so the runner can hand
   * a file whose formatting it owned to the checker that formats it otherwise.
   */
  readonly skipped: readonly string[];
}

export const EmptyOutcome: CheckOutcome = {
  findings: [],
  guidance: '',
  notes: [],
  passed: [],
  rewrote: [],
  skipped: [],
};

/**
 * Builds the outcome of a checker that could not run: a note in a session, where the turn goes on
 * and the next pass retries, and a finding at a commit or a push, where a note would let the
 * content through unchecked.
 *
 * @param {CheckRun} run The invocation that could not complete.
 * @param {string} message What stopped the checker, naming the checker.
 * @param {Partial<CheckOutcome>} [partial] Whatever the checker did manage before it stopped.
 *
 * @returns {CheckOutcome} The outcome, carrying the message where the trigger puts it.
 */
export const couldNotRun = (
  run: CheckRun,
  message: string,
  partial: Partial<CheckOutcome> = {},
): CheckOutcome => ({
  ...EmptyOutcome,
  ...partial,
  ...(isGitTrigger(run.trigger) ? { findings: [message] } : { notes: [message] }),
});

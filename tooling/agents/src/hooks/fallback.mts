import { fileURLToPath } from 'node:url';

import type { HookSpawn, LastCommitExit, LastCommitOutput } from './last-commit-run.mts';

import {
  HookDefectCodes,
  HookFallbackFailedStatus,
  HookFallbackSignal,
  HookFallbackTimeoutMs,
  HookFallbackVariable,
} from '../../../monorepo/src/config/hook-fallback.mts';

import { recordHookFailure } from './failure-record.mts';
import {
  lastCommitSignalsIn,
  lastCommitSourceOf,
  runFromLastCommitSource,
} from './last-commit-run.mts';

export type { HookChildResult, HookSpawn } from './last-commit-run.mts';

/**
 * Defines a failed hook run and the process it failed in.
 */
export interface AnswerHookFailureOptions {
  /**
   * The hook's identifier, followed by the arguments the settings command passes after it.
   */
  readonly argv: readonly string[];
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly failure: unknown;
  /**
   * The verdict that the caller refuses the call where no run from the last commit answers it, so
   * the report never names the failure as failed open.
   */
  readonly isRefused: boolean;
  readonly now: () => Date;
  /**
   * The destination of the stdout of a run from the last commit.
   *
   * @default 'inherited'
   */
  readonly output?: LastCommitOutput;
  /**
   * The hook's payload as it was read from stdin.
   */
  readonly payload: string;
  readonly root: string;
  readonly spawn: HookSpawn;
}

/**
 * Defines a run of a script from the last commit's source in place of a failed hook run.
 */
export interface LastCommitRunOptions extends Pick<
  AnswerHookFailureOptions,
  'argv' | 'env' | 'output' | 'payload' | 'root' | 'spawn'
> {
  /**
   * The absolute path of the script to run.
   */
  readonly script: string;
}

/**
 * Defines how a run from the last commit ended: answered, with its output and status, or not
 * answered, with the reason.
 */
export type LastCommitRun =
  | {
      readonly kind: 'answered';
      readonly output: string;
      readonly reason?: never;
      readonly status: number;
    }
  | {
      readonly kind: 'unanswered';
      readonly output?: never;
      readonly reason: string;
      readonly status?: never;
    };

/**
 * Defines the verdict on a failed hook run: answered by a run from the last commit, failed again
 * inside such a run, or left unanswered.
 */
export type HookFailureAnswer =
  | { readonly kind: 'answered'; readonly output: string; readonly status: number }
  | { readonly kind: 'failed-in-fallback'; readonly output?: never; readonly status?: never }
  | { readonly kind: 'unanswered'; readonly output?: never; readonly status?: never };

const ExecScript = fileURLToPath(new URL('./exec.mts', import.meta.url));

/**
 * Checks whether a thrown value is an error of a kind that half-edited code produces.
 */
export const isCodeDefect = (error: unknown): boolean =>
  error instanceof SyntaxError ||
  error instanceof ReferenceError ||
  error instanceof TypeError ||
  (error instanceof Error && 'code' in error && HookDefectCodes.some(code => code === error.code));

const exitedRunOf = ({
  output,
  status,
}: Extract<LastCommitExit, { readonly kind: 'exited' }>): LastCommitRun => {
  if (status === HookFallbackFailedStatus) {
    return { kind: 'unanswered', reason: "the last commit's copy failed too" };
  }
  const signals = lastCommitSignalsIn(output);
  if (!signals.includes(HookFallbackSignal.Loaded)) {
    return { kind: 'unanswered', reason: "the last commit's source was not loaded" };
  }
  return signals.includes(HookFallbackSignal.Answered)
    ? { kind: 'answered', output: String(output.at(1) ?? ''), status }
    : { kind: 'unanswered', reason: "the last commit's copy did not report an answer" };
};

const lastCommitRunOf = (exit: LastCommitExit): LastCommitRun => {
  switch (exit.kind) {
    case 'exited':
      return exitedRunOf(exit);
    case 'signaled':
      return { kind: 'unanswered', reason: `the run was ended by ${String(exit.signal)}` };
    case 'spawn-failed':
      return { kind: 'unanswered', reason: String(exit.error) };
  }
};

const runFromLastCommit = ({
  argv,
  env,
  output,
  payload,
  root,
  script,
  spawn,
}: LastCommitRunOptions): LastCommitRun => {
  const source = lastCommitSourceOf(root);
  switch (source.kind) {
    case 'available':
      return lastCommitRunOf(
        runFromLastCommitSource(source, {
          argv,
          env,
          output,
          script,
          spawn,
          stdin: { kind: 'piped', payload, timeoutMs: HookFallbackTimeoutMs },
        }),
      );
    case 'unavailable':
      return { kind: 'unanswered', reason: source.reason };
  }
};

const unansweredLineOf = ({ argv, failure, isRefused }: AnswerHookFailureOptions): string =>
  `${String(argv.at(0))} ${isRefused ? 'failed' : 'failed open'}: ${String(failure)}\n`;

/**
 * Runs a script from the last commit's source and reports whether it answered, a throw included as
 * the reason it did not.
 */
export const attemptedLastCommitRunOf = (options: LastCommitRunOptions): LastCommitRun => {
  try {
    return runFromLastCommit(options);
  } catch (error) {
    return { kind: 'unanswered', reason: String(error) };
  }
};

/**
 * Decides how a failed hook run is answered, recording and reporting the failure and running the
 * hook from the last commit's source where {@link isCodeDefect} holds for it. The failure is
 * recorded as unanswered before that run, and the record is marked answered only where the run
 * answers.
 *
 * Within a run that is itself from the last commit, the failure is reported and nothing is run or
 * recorded.
 *
 * @returns {HookFailureAnswer}
 *   The verdict, with the output and status of a run from the last commit where one answered.
 */
export const hookFailureAnswerOf = (options: AnswerHookFailureOptions): HookFailureAnswer => {
  const hook = String(options.argv.at(0));
  if (options.env[HookFallbackVariable.Active] !== undefined) {
    try {
      process.stderr.write(
        `${hook} failed in the last commit's copy: ${String(options.failure)}\n`,
      );
    } catch (error) {
      process.stderr.write(`${hook} failed with an unprintable error: ${String(error)}\n`);
    }
    return { kind: 'failed-in-fallback' };
  }
  const markRecordAnswered = recordHookFailure({
    argv: options.argv,
    failure: options.failure,
    now: options.now,
    root: options.root,
  });
  if (!isCodeDefect(options.failure)) {
    process.stderr.write(unansweredLineOf(options));
    return { kind: 'unanswered' };
  }
  const run = attemptedLastCommitRunOf({ ...options, script: ExecScript });
  switch (run.kind) {
    case 'answered':
      markRecordAnswered();
      process.stderr.write(`${hook} ran from the last commit: ${String(options.failure)}\n`);
      return { kind: 'answered', output: run.output, status: run.status };
    case 'unanswered':
      process.stderr.write(unansweredLineOf(options));
      process.stderr.write(`${hook} did not run from the last commit: ${run.reason}\n`);
      return { kind: 'unanswered' };
  }
};

/**
 * Answers a failed hook run as {@link hookFailureAnswerOf} decides, setting the exit status to the
 * status of the run that answered, or to {@link HookFallbackFailedStatus} within a run that is
 * itself from the last commit.
 *
 * @returns {boolean} The verdict that a run from the last commit answered the failure.
 */
export const answerHookFailure = (options: AnswerHookFailureOptions): boolean => {
  const answer = hookFailureAnswerOf(options);
  switch (answer.kind) {
    case 'answered':
      process.exitCode = answer.status;
      return true;
    case 'failed-in-fallback':
      process.exitCode = HookFallbackFailedStatus;
      return false;
    case 'unanswered':
      return false;
  }
};

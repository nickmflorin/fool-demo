import { spawnSync } from 'node:child_process';

import type { HookFailureAnswer } from './fallback.mts';
import type { HookOutcome } from '../../../lib/src/claude-hooks.mts';

import {
  HookCrashedStatus,
  HookRefusedStatus,
} from '../../../monorepo/src/config/hook-dispatch.mts';
import {
  HookFallbackFailedStatus,
  HookFallbackVariable,
} from '../../../monorepo/src/config/hook-fallback.mts';
import { HookAnswer } from '../../../monorepo/src/model/claude/hook-answer.mts';
import { HookAnswers } from '../../../monorepo/src/model/claude/hook-answers.mts';
import { HookInvocation } from '../../../monorepo/src/model/claude/hook-invocation.mts';

/**
 * Defines the process a hook the dispatcher was handed runs in.
 */
export interface DispatchedHookOptions {
  /**
   * The promise that settles with an exception the process did not catch while the hook ran.
   */
  readonly crash: Promise<unknown>;
  readonly env: Readonly<Partial<Record<string, string>>>;
  /**
   * The `hook_event_name` the payload carries, or null where the payload cannot be read.
   */
  readonly event: unknown;
  readonly now: () => Date;
  /**
   * The hook's payload as it was read from stdin.
   */
  readonly payload: string;
  /**
   * The checkout the hook acts on.
   */
  readonly root: string;
}

interface DispatchedFailure {
  readonly failure: unknown;
  readonly isThrown: boolean;
}

interface EntryRunOptions {
  readonly onAnswer: (outcome: NonNullable<HookOutcome>) => void;
  readonly onHold: (status: number) => void;
  readonly payload: string;
}

interface FailureAnswerOptions extends DispatchedHookOptions {
  readonly dispatched: DispatchedFailure;
  readonly isRefused: boolean;
}

interface UnansweredReportOptions extends FailureAnswerOptions {
  readonly fallbackError: unknown;
}

const entryFailureOf = async (
  invocation: HookInvocation,
  { onAnswer, onHold, payload }: EntryRunOptions,
): Promise<DispatchedFailure | null> => {
  try {
    const { runHookEntry } = await import('./entry.mts');
    const outcome = await runHookEntry({ argv: invocation.argv, onAnswer, onHold, payload });
    return outcome === null ? null : { failure: outcome.failure, isThrown: false };
  } catch (error) {
    return { failure: error, isThrown: true };
  }
};

const reportUnanswered = async (
  invocation: HookInvocation,
  { dispatched, fallbackError, isRefused, now, root }: UnansweredReportOptions,
): Promise<void> => {
  const failureVerb = isRefused ? 'failed' : 'failed open';
  try {
    process.stderr.write(`${invocation.id} ${failureVerb}: ${String(dispatched.failure)}\n`);
    process.stderr.write(
      `${invocation.id} did not run from the last commit: ${String(fallbackError)}\n`,
    );
  } catch (error) {
    process.stderr.write(
      `${invocation.id} ${failureVerb} with an unprintable error: ${String(error)}\n`,
    );
  }
  try {
    const { recordHookFailure } = await import('./failure-record.mts');
    recordHookFailure({ argv: invocation.argv, failure: dispatched.failure, now, root });
  } catch (error) {
    process.stderr.write(`The hook failure could not be recorded: ${String(error)}\n`);
  }
};

const reportFallbackRunFailure = (invocation: HookInvocation, error: unknown): void => {
  try {
    process.stderr.write(`${invocation.id} failed in the last commit's copy: ${String(error)}\n`);
  } catch (unprintable) {
    process.stderr.write(
      `${invocation.id} failed with an unprintable error: ${String(unprintable)}\n`,
    );
  }
};

const fallbackVerdictOf = async (
  invocation: HookInvocation,
  options: FailureAnswerOptions,
): Promise<HookFailureAnswer> => {
  try {
    const { hookFailureAnswerOf } = await import('./fallback.mts');
    return hookFailureAnswerOf({
      argv: invocation.argv,
      env: options.env,
      failure: options.dispatched.failure,
      isRefused: options.isRefused,
      now: options.now,
      output: 'captured',
      payload: options.payload,
      root: options.root,
      spawn: spawnSync,
    });
  } catch (error) {
    if (options.env[HookFallbackVariable.Active] === undefined) {
      await reportUnanswered(invocation, { ...options, fallbackError: error });
    } else {
      reportFallbackRunFailure(invocation, error);
    }
    return { kind: 'unanswered' };
  }
};

const answerOfFailure = async (
  invocation: HookInvocation,
  options: FailureAnswerOptions,
): Promise<HookAnswer> => {
  const verdict = await fallbackVerdictOf(invocation, options);
  switch (verdict.kind) {
    case 'answered':
      return HookAnswer.fromOutput(verdict.output, { status: verdict.status });
    case 'failed-in-fallback':
      return HookAnswer.of(null, { status: HookFallbackFailedStatus });
    case 'unanswered':
      if (!options.isRefused) {
        return HookAnswer.of(null, {
          status: options.dispatched.isThrown ? HookCrashedStatus : 0,
        });
      }
      process.stderr.write(
        `${invocation.id} did not fail open: it refused the call, because an agent definition ` +
          'registers it\n',
      );
      return HookAnswer.of(null, { status: HookRefusedStatus });
  }
};

/**
 * Runs a hook the dispatcher was handed in this process and returns its answer, taking the answer
 * from a run of the last commit's source where the hook fails without one.
 */
export const runDispatchedHook = async (
  invocation: HookInvocation,
  options: DispatchedHookOptions,
): Promise<HookAnswer> => {
  const outcomes: NonNullable<HookOutcome>[] = [];
  const holds: number[] = [];
  const dispatched = await Promise.race([
    entryFailureOf(invocation, {
      onAnswer: outcome => {
        outcomes.push(outcome);
      },
      onHold: status => {
        holds.push(status);
      },
      payload: options.payload,
    }),
    options.crash.then((crash): DispatchedFailure => ({ failure: crash, isThrown: true })),
  ]);
  const answer = HookAnswer.of(outcomes.at(0) ?? null, { status: holds.at(-1) ?? 0 });
  if (dispatched === null) {
    return answer;
  }
  if (options.env[HookFallbackVariable.Active] !== undefined) {
    return answerOfFailure(invocation, { ...options, dispatched, isRefused: false });
  }
  if (!answer.hasAnswer) {
    return answerOfFailure(invocation, {
      ...options,
      dispatched,
      isRefused: invocation.refusesUnansweredAt(options.event),
    });
  }
  await reportUnanswered(invocation, {
    ...options,
    dispatched,
    fallbackError: 'the hook had already answered',
    isRefused: false,
  });
  return answer;
};

/**
 * Defines the process the hooks of one dispatch run in, and where it reports what no hook answers.
 */
export interface DispatchHooksOptions {
  readonly crashOf: () => Promise<unknown>;
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly event: unknown;
  readonly now: () => Date;
  readonly onHookSettled: () => void;
  readonly payload: string;
  readonly root: string;
  readonly writeError: (text: string) => void;
}

/**
 * Runs the hook each word names, one after another in the order given, and returns their answers
 * merged into one.
 *
 * The dispatcher loads this module through a dynamic import, so a tree too broken to load it still
 * reaches the dispatcher's run of the last commit's copy.
 */
export const dispatchHooks = async (
  words: readonly string[],
  { crashOf, onHookSettled, writeError, ...options }: DispatchHooksOptions,
): Promise<HookAnswers> => {
  const answers: HookAnswer[] = [];
  for (const word of words) {
    const answer = await runDispatchedHook(HookInvocation.fromWord(word), {
      ...options,
      crash: crashOf(),
    });
    onHookSettled();
    if (answer.strayOutput !== '') {
      writeError(`${word} answered with text that is no answer: ${answer.strayOutput}\n`);
    }
    answers.push(answer);
  }
  return HookAnswers.of(answers);
};

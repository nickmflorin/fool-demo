/**
 * Runs the Claude Code hook a settings command names, reading its payload from stdin and writing
 * its answer to stdout.
 *
 * Only Node's built-ins are imported statically, because a static import that fails to load stops
 * the file before any `try` in it runs, and no run from the last commit could then start.
 *
 * Arguments:
 * - `<hook-id>`: the identifier of the hook to run, as the hook registry declares it.
 * - `[args…]`: handed to the hook in order, such as the trigger naming which of its events fired.
 *
 * @example
 * node tooling/agents/src/hooks/exec.mts worktree-isolation
 *
 * @example
 * node tooling/agents/src/hooks/exec.mts check-runner after-edit
 */
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { enableCompileCache } from 'node:module';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

import type { HookEntryFailure } from './entry.mts';

interface AnswerFromLastCommitOptions {
  readonly failure: unknown;
  readonly isRefused: boolean;
}

interface ReportUnansweredOptions {
  readonly fallbackError: unknown;
  readonly isRefused: boolean;
}

enableCompileCache();

const Argv = process.argv.slice(2);

/**
 * Defines the exit status that refuses the call a hook runs on.
 *
 * Claude Code reads exit status 2 as blocking the call only at `PreToolUse`, and it discards the
 * hook's stdout once the hook exits with it, so a hook that has already answered is never refused.
 */
const RefusedStatus = 2;
const CheckoutRoot = realpathSync(fileURLToPath(new URL('../../../..', import.meta.url)));
const IsFallbackRun = 'HOOK_RUNNER_FALLBACK' in process.env;
const now = (): Date => new Date();

let payload = '';

let isAnswered = false;

/**
 * Reads the payload and runs the hook, answering with the {@link HookEntryFailure} of the run, or
 * with null where it had none. A failure the function catches itself, rather than one the run hands
 * back, is marked `isThrown`.
 *
 * JavaScript can throw `null` or `undefined`, and the wrapper keeps such a throw apart from a run
 * with no failure.
 */
const runEntry = async (): Promise<(HookEntryFailure & { readonly isThrown?: true }) | null> => {
  try {
    payload = process.stdin.isTTY ? '' : await text(process.stdin);
    const { runHookEntry } = await import('./entry.mts');
    return await runHookEntry({ argv: Argv, payload });
  } catch (error) {
    return { failure: error, isThrown: true };
  }
};

/**
 * Reports on stderr a hook failure that no run from the last commit answers, because the run failed
 * to start or the hook had already answered, as failed open only where the call is not refused, and
 * records the failure.
 *
 * The built-in `String` throws on some values, such as an object with a null prototype, so a
 * failure that cannot be printed gets a report of its own.
 */
const reportUnanswered = async (
  failure: unknown,
  { fallbackError, isRefused }: ReportUnansweredOptions,
): Promise<void> => {
  const hook = String(Argv.at(0));
  const failureVerb = isRefused ? 'failed' : 'failed open';
  try {
    process.stderr.write(`${hook} ${failureVerb}: ${String(failure)}\n`);
    process.stderr.write(`${hook} did not run from the last commit: ${String(fallbackError)}\n`);
  } catch (error) {
    process.stderr.write(`${hook} ${failureVerb} with an unprintable error: ${String(error)}\n`);
  }
  try {
    const { recordHookFailure } = await import('./failure-record.mts');
    recordHookFailure({ argv: Argv, failure, now, root: CheckoutRoot });
  } catch (error) {
    process.stderr.write(`The hook failure could not be recorded: ${String(error)}\n`);
  }
};

const answerFromLastCommit = async ({
  failure,
  isRefused,
}: AnswerFromLastCommitOptions): Promise<boolean> => {
  const { answerHookFailure } = await import('./fallback.mts');
  return answerHookFailure({
    argv: Argv,
    env: process.env,
    failure,
    isRefused,
    now,
    payload,
    root: CheckoutRoot,
    spawn: spawnSync,
  });
};

const isAnsweredFromLastCommit = async (options: AnswerFromLastCommitOptions): Promise<boolean> => {
  try {
    return await answerFromLastCommit(options);
  } catch (error) {
    await reportUnanswered(options.failure, {
      fallbackError: error,
      isRefused: options.isRefused,
    });
    return false;
  }
};

const answerFallbackRunFailure = async (failure: unknown): Promise<void> => {
  try {
    await answerFromLastCommit({ failure, isRefused: false });
  } catch (error) {
    const hook = String(Argv.at(0));
    try {
      process.stderr.write(`${hook} failed in the last commit's copy: ${String(error)}\n`);
    } catch (unprintable) {
      process.stderr.write(`${hook} failed with an unprintable error: ${String(unprintable)}\n`);
    }
  }
};

const loadHookRegistry = async () => {
  try {
    return await import('../../../monorepo/src/config/hooks.mts');
  } catch (error) {
    process.stderr.write(
      `${String(Argv.at(0))} cannot refuse the call, as the hook registry could not be loaded: ` +
        `${String(error)}\n`,
    );
    return null;
  }
};

const parsedPayloadOf = (): unknown => {
  try {
    return JSON.parse(payload);
  } catch (error) {
    process.stderr.write(
      `${String(Argv.at(0))} cannot tell the event it runs at from its payload: ` +
        `${String(error)}\n`,
    );
    return null;
  }
};

const payloadEventOf = (): unknown => {
  const parsed = parsedPayloadOf();
  return typeof parsed === 'object' && parsed !== null && 'hook_event_name' in parsed
    ? parsed.hook_event_name
    : null;
};

const isRefusedWhereUnanswered = async (): Promise<boolean> => {
  const registry = await loadHookRegistry();
  const hook = Argv.at(0);
  if (!registry?.ClaudeHooks.isId(hook)) {
    return false;
  }
  switch (registry.ClaudeHooks.get(hook).registeredIn) {
    case registry.HookRegistration.Agents:
      return payloadEventOf() === registry.ClaudeHookEvent.PreToolUse;
    case registry.HookRegistration.Settings:
      return false;
  }
};

/**
 * Answers a hook failure with a run from the last commit's copy of the hook, or refuses the call
 * where no such run answers and an agent definition registers the hook at a `PreToolUse` event.
 *
 * Claude Code reads a hook's stdout as its one answer, so a failure that arrives after the hook has
 * answered, from a crash after output or a late rejection, is reported and never answered again.
 */
const answerFailure = async (failure: unknown): Promise<void> => {
  if (IsFallbackRun) {
    await answerFallbackRunFailure(failure);
    return;
  }
  if (isAnswered || process.stdout.bytesWritten > 0) {
    await reportUnanswered(failure, {
      fallbackError: 'the hook had already answered',
      isRefused: false,
    });
    return;
  }
  isAnswered = true;
  const isRefused = await isRefusedWhereUnanswered();
  if ((await isAnsweredFromLastCommit({ failure, isRefused })) || !isRefused) {
    return;
  }
  process.stderr.write(
    `${String(Argv.at(0))} did not fail open: it refused the call, because an agent definition ` +
      'registers it\n',
  );
  process.exitCode = RefusedStatus;
};

/**
 * Answers a crash of the runner's process as a hook failure, on the terms {@link answerFailure}
 * sets.
 *
 * An unhandled rejection counts as a crash too, because Node raises it as an uncaught exception.
 */
const answerCrash = (crash: unknown): Promise<void> => answerFailure(crash);

if (!IsFallbackRun) {
  process.once('uncaughtException', crash => {
    void answerCrash(crash)
      .catch((error: unknown) => {
        process.stderr.write(`The hook crash could not be answered: ${String(error)}\n`);
      })
      .finally(() => {
        process.exitCode ??= 1;
        process.exit();
      });
  });
}

const outcome = await runEntry();
if (outcome !== null) {
  await answerFailure(outcome.failure);
  if (outcome.isThrown) {
    process.exitCode ??= 1;
  }
}

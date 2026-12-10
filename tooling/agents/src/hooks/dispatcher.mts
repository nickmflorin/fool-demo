/**
 * Runs each hook its arguments name against the one event payload on stdin, in order, and writes
 * their answers merged into one.
 *
 * Arguments:
 *
 * - `<hook>[:<argument>]...`: a hook to run, as one word joining its identifier to each argument it
 *   takes with a colon
 *
 * @example
 *   node tooling/agents/src/hooks/dispatcher.mts missing-install change-scope:pre-edit
 */
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { enableCompileCache } from 'node:module';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

enableCompileCache();

const setExitCode = (status: number): void => {
  process.exitCode = status;
};

const Words = process.argv.slice(2);
const CheckoutRoot = realpathSync(fileURLToPath(new URL('../../../..', import.meta.url)));
const DispatcherScript = fileURLToPath(import.meta.url);
const IsFallbackRun = 'HOOK_RUNNER_FALLBACK' in process.env;
const RefusedStatus = 2;
const CrashedStatus = 1;
const now = (): Date => new Date();

let resolveCrash: ((crash: unknown) => void) | null = null;

let hasCrashed = false;

const crashOf = (): Promise<unknown> =>
  new Promise(resolve => {
    resolveCrash = resolve;
  });

const parsedPayloadOf = (payload: string): unknown => {
  try {
    return JSON.parse(payload);
  } catch (error) {
    process.stderr.write(
      'The dispatched hooks cannot tell the event they run at from their payload: ' +
        `${String(error)}\n`,
    );
    return null;
  }
};

const eventOf = (payload: string): unknown => {
  const parsed = parsedPayloadOf(payload);
  return typeof parsed === 'object' && parsed !== null && 'hook_event_name' in parsed
    ? parsed.hook_event_name
    : null;
};

const dispatch = async (payload: string): Promise<void> => {
  const { dispatchHooks } = await import('./dispatched-hook.mts');
  const { output, status } = await dispatchHooks(Words, {
    crashOf,
    env: process.env,
    event: eventOf(payload),
    now,
    onHookSettled: () => {
      resolveCrash = null;
    },
    payload,
    root: CheckoutRoot,
    writeError: line => {
      process.stderr.write(line);
    },
  });
  setExitCode(status);
  process.stdout.write(output, () => {
    if (hasCrashed) {
      process.exit();
    }
  });
};

const isAnsweredFromLastCommit = async (failure: unknown, payload: string): Promise<boolean> => {
  const [{ attemptedLastCommitRunOf, isCodeDefect }, { recordHookFailure }] = await Promise.all([
    import('./fallback.mts'),
    import('./failure-record.mts'),
  ]);
  const markers = Words.map(word =>
    recordHookFailure({ argv: [word], failure, now, root: CheckoutRoot }),
  );
  if (!isCodeDefect(failure)) {
    process.stderr.write(`The dispatched hooks failed open: ${String(failure)}\n`);
    return false;
  }
  const run = attemptedLastCommitRunOf({
    argv: Words,
    env: process.env,
    output: 'inherited',
    payload,
    root: CheckoutRoot,
    script: DispatcherScript,
    spawn: spawnSync,
  });
  switch (run.kind) {
    case 'answered':
      for (const markAnswered of markers) {
        markAnswered();
      }
      process.exitCode = run.status;
      process.stderr.write(`The dispatched hooks ran from the last commit: ${String(failure)}\n`);
      return true;
    case 'unanswered':
      process.stderr.write(`The dispatched hooks failed: ${String(failure)}\n`);
      process.stderr.write(
        `The dispatched hooks did not run from the last commit: ${run.reason}\n`,
      );
      return false;
  }
};

const isRefusedWhereUnanswered = async (payload: string): Promise<boolean> => {
  try {
    const { HookInvocation } =
      await import('../../../monorepo/src/model/claude/hook-invocation.mts');
    const event = eventOf(payload);
    return Words.some(word => HookInvocation.fromWord(word).refusesUnansweredAt(event));
  } catch (error) {
    process.stderr.write(
      'The dispatched hooks cannot refuse the call, as the hook registry could not be loaded: ' +
        `${String(error)}\n`,
    );
    return false;
  }
};

const answerDispatchFailure = async (failure: unknown, payload: string): Promise<void> => {
  if (IsFallbackRun) {
    process.stderr.write(
      `The dispatched hooks failed in the last commit's copy: ${String(failure)}\n`,
    );
    process.exitCode = CrashedStatus;
    return;
  }
  try {
    if (await isAnsweredFromLastCommit(failure, payload)) {
      return;
    }
  } catch (error) {
    process.stderr.write(
      `The dispatched hooks failed open: ${String(failure)}\n` +
        `The dispatched hooks did not run from the last commit: ${String(error)}\n`,
    );
  }
  if (!(await isRefusedWhereUnanswered(payload))) {
    setExitCode(CrashedStatus);
    return;
  }
  process.stderr.write(
    'The dispatched hooks did not fail open: they refused the call, because an agent definition ' +
      'registers one of them\n',
  );
  process.exitCode = RefusedStatus;
};

const run = async (): Promise<void> => {
  const payload = process.stdin.isTTY ? '' : await text(process.stdin);
  try {
    await dispatch(payload);
  } catch (error) {
    await answerDispatchFailure(error, payload);
  }
};

if (!IsFallbackRun) {
  process.on('uncaughtException', crash => {
    hasCrashed = true;
    if (resolveCrash === null) {
      process.stderr.write(`A dispatched hook crashed outside its own run: ${String(crash)}\n`);
      return;
    }
    resolveCrash(crash);
  });
}

await run().catch((error: unknown) => {
  process.stderr.write(`The hook dispatcher could not run: ${String(error)}\n`);
  process.exitCode = CrashedStatus;
});

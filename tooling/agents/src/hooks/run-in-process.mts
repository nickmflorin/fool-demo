/**
 * Hands the hook runner this process: its stdin, its stdout, its environment and the checkout this
 * file sits in.
 *
 * The runner's entry and every per-hook entry `.claude/settings.json` still names call it, so the
 * process is wired in one place. The file is read before the worktree guard runs, so it imports
 * only built-ins and relative paths.
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { RunHookOptions } from './run-hook.mts';

import { renderAnswer } from '../../../lib/src/claude-hooks.mts';
import { ClaudeHooks } from '../../../monorepo/src/config/hooks.mts';

import { HookLoaders } from './loaders.mts';
import { runHook } from './run-hook.mts';

interface RunHookInProcessOptions {
  /**
   * The stream the payload arrives on.
   *
   * Stdin can be read only once, so a payload already read from it has to be supplied again as a
   * stream.
   *
   * @default process.stdin
   */
  readonly input?: RunHookOptions<string>['input'];
  /**
   * The receiver of the hook's answer, supplied in place of writing it to stdout.
   */
  readonly onAnswer?: RunHookOptions<string>['answer'];
  readonly onFailure?: RunHookOptions<string>['onFailure'];
  /**
   * The receiver of the exit status a guarded hook is held closed at, supplied in place of setting
   * the exit status of the process.
   */
  readonly onHold?: RunHookOptions<string>['onHold'];
}

const writeAnswer: RunHookOptions<string>['answer'] = outcome => {
  process.stdout.write(renderAnswer(outcome));
};

/**
 * Runs the hook an identifier names in this process, reading its payload from stdin unless another
 * input is supplied, and writing its answer to stdout unless another receiver is supplied.
 *
 * @param {string | undefined} id The hook's identifier, as the settings command passes it.
 * @param {readonly string[]} args The arguments the settings command passes after the identifier.
 * @param {RunHookInProcessOptions} [options={}]
 *   The payload's input and the receivers of the run's answer, its hold and what it throws.
 *
 * @returns {Promise<boolean>} Whether a hook was dispatched, as {@link runHook} answers.
 */
/* istanbul ignore next -- the process shell: it hands `runHook` the real stdout and environment
   and, by default, the real stdin, which the suite cannot host, and every decision it acts on is
   `runHook`'s, covered directly. Permanent: the shell stays a shell. */
export const runHookInProcess = (
  id: string | undefined,
  args: readonly string[],
  {
    input = process.stdin,
    onAnswer = writeAnswer,
    onFailure,
    onHold,
  }: RunHookInProcessOptions = {},
): Promise<boolean> =>
  runHook(id, {
    answer: onAnswer,
    args,
    checkoutRoot: realpathSync(fileURLToPath(new URL('../../../..', import.meta.url))),
    env: process.env,
    hooks: ClaudeHooks,
    input,
    loaders: HookLoaders,
    onFailure,
    onHold,
    processCwd: process.cwd(),
  });

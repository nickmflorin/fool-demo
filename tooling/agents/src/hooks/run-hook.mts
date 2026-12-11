/**
 * Speaks the hook protocol on behalf of every hook.
 *
 * The runner reads this file before the guard has decided whether the hook may run, so everything
 * it imports at load is a relative path to a file that imports only Node's built-ins.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { ClaudeHookMode } from '@tooling/monorepo/config/hooks';

import type { HookLoader } from './loaders.mts';
import type { HookContext, HookOutcome } from '../../../lib/src/claude-hooks.mts';

import {
  isFenceError,
  parseHookPayload,
  runGuarded,
} from '../../../github/src/worktrees/guard.mts';
import {
  field,
  NoSession,
  readStdin,
  sessionSegment,
  settingOr,
  stringField,
} from '../../../lib/src/claude-hooks.mts';

// <--- DEMO ONLY ---> run recorder: the seam the recorder observes hooks through
/**
 * Defines the variable naming a module, relative to the checkout root, that observes each hook's
 * run by exporting `observeHookRun`. Unset, no observer runs.
 */
const HookRunObserverVariable = 'CLAUDE_HOOK_RUN_OBSERVER';

/**
 * Hands one hook's run to the observer the environment names, after the hook has answered.
 *
 * An observer that cannot load or fails leaves the hook's answer as it is.
 */
const observed = async (
  env: Readonly<Partial<Record<string, string>>>,
  run: {
    readonly checkoutRoot: string;
    readonly hook: string;
    readonly outcome: HookOutcome;
    readonly payload: unknown;
  },
): Promise<void> => {
  const observer = env[HookRunObserverVariable];
  if (observer === undefined || observer === '') {
    return;
  }
  try {
    const loaded: unknown = await import(pathToFileURL(join(run.checkoutRoot, observer)).href);
    const observe: unknown =
      typeof loaded === 'object' && loaded !== null && 'observeHookRun' in loaded
        ? loaded.observeHookRun
        : undefined;
    if (typeof observe === 'function') {
      await (observe as (value: typeof run) => Promise<void>)(run);
    }
  } catch {
    // The run goes unobserved.
  }
};

/**
 * Defines the part of a hook's registry entry the runner reads.
 */
export interface RunnableHookEntry {
  /**
   * Whether the hook is held closed in a worktree that is unseeded or whose install reaches the
   * fence.
   */
  readonly guarded: boolean;
  /**
   * The variable that sets the hook's mode and its fallback, absent for a hook with no mode.
   */
  readonly mode?: ClaudeHookMode;
}

/**
 * Defines the registry surface the runner checks an identifier against.
 *
 * @template Id The identifiers the registry holds.
 */
export interface HookRegistry<Id extends string> {
  readonly get: (id: NoInfer<Id>) => RunnableHookEntry;
  readonly isId: (value: unknown) => value is Id;
}

/**
 * Defines the process a hook runs in, and the registry and loaders it is found through.
 *
 * @template Id The identifiers the registry holds.
 */
export interface RunHookOptions<Id extends string> {
  /**
   * The receiver of the outcome the hook returns, called only where the hook answers.
   */
  readonly answer: (outcome: NonNullable<HookOutcome>) => void;
  /**
   * The arguments the settings command passes after the hook's identifier.
   */
  readonly args: readonly string[];
  /**
   * The checkout the runner was launched from, which the guard inspects and the hook acts on.
   */
  readonly checkoutRoot: string;
  /**
   * The environment a hook's mode variable and `CLAUDE_PROJECT_DIR` are read from.
   */
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly hooks: HookRegistry<Id>;
  /**
   * The stream the payload arrives on, read once.
   */
  readonly input: NodeJS.ReadableStream;
  /**
   * The loader of each hook the runner runs, where a registered hook with none is run by its own
   * path rather than through the runner.
   */
  readonly loaders: Readonly<Partial<Record<NoInfer<Id>, HookLoader>>>;
  /**
   * The receiver of what a hook's run throws, supplied in place of the report that the hook failed
   * open. A throw that holds a guarded hook closed never reaches it.
   */
  readonly onFailure?: ((error: unknown) => void) | undefined;
  /**
   * The receiver of the exit status a guarded hook is held closed at, supplied in place of setting
   * the exit status of the process.
   */
  readonly onHold?: ((status: number) => void) | undefined;
  /**
   * The process's working directory, which a payload with no `cwd` falls back to after
   * `CLAUDE_PROJECT_DIR`.
   */
  readonly processCwd: string;
}

/**
 * Loads the settings registry's lookup by variable name, or returns undefined where the registry
 * cannot be loaded.
 *
 * A failed load leaves the mode unvalidated rather than aborting the hook, because a hook that
 * reports a missing install has to run in a checkout whose install is missing.
 *
 * @throws {Error} Where the load resolves into the fence.
 */
const loadOverrideNamed = async () => {
  try {
    return (await import('../settings/overrides.mts')).overrideNamed;
  } catch (error) {
    if (isFenceError(error)) {
      throw error;
    }
    process.stderr.write(`the settings registry could not be loaded: ${String(error)}\n`);
    return undefined;
  }
};

/**
 * Resolves a hook's mode from its variable, taking the entry's fallback where the variable is unset
 * or, once the settings registry has loaded, holds a value the registry does not list for that
 * hook.
 *
 * A typo such as `Deny` would otherwise reach the hook as a mode it does not recognize. A value
 * equal to the fallback skips the registry, which could only return the fallback for it, so a run
 * of a hook that declares a mode pays for zod and a parse of every entry only when the variable
 * holds another value.
 */
const modeOf = async (
  mode: ClaudeHookMode | undefined,
  env: Readonly<Partial<Record<string, string>>>,
): Promise<string> => {
  if (mode === undefined) {
    return '';
  }
  const value = settingOr(env[mode.variable], mode.fallback);
  if (value === mode.fallback) {
    return value;
  }
  const overrideNamed = await loadOverrideNamed();
  const values = overrideNamed?.(mode.variable)?.values;
  return values === undefined || values.includes(value) ? value : mode.fallback;
};

const dispatchHook = async <Id extends string>(
  id: Id,
  {
    answer,
    args,
    checkoutRoot,
    env,
    hooks,
    input,
    loaders,
    onFailure,
    onHold,
    processCwd,
  }: RunHookOptions<Id>,
): Promise<boolean> => {
  const loader = loaders[id];
  if (loader === undefined) {
    process.stderr.write(`${id} runs by its own path, not through the hook runner\n`);
    return false;
  }
  const entry = hooks.get(id);
  const payload = parseHookPayload(await readStdin(input));
  const cwd = field(payload, 'cwd');
  const context: Omit<HookContext, 'mode'> = {
    args,
    checkoutRoot,
    cwd: typeof cwd === 'string' ? cwd : (env.CLAUDE_PROJECT_DIR ?? processCwd),
    session: sessionSegment(stringField(payload, 'session_id') ?? NoSession),
  };

  const run = async (): Promise<void> => {
    const mode = await modeOf(entry.mode, env);
    const hook = await loader();
    const outcome = await hook(payload, { ...context, mode });
    if (outcome !== null) {
      answer(outcome);
    }
    // <--- DEMO ONLY ---> run recorder
    await observed(env, { checkoutRoot, hook: id, outcome, payload });
  };

  if (entry.guarded) {
    await runGuarded(id, run, { checkoutRoot, onFailure, onHold, payload });
  } else {
    await run();
  }
  return true;
};

/**
 * Runs the hook an identifier names, with the payload read from the input, and hands its answer to
 * `answer`. An identifier the registry does not hold, and a registered hook with no loader, run
 * nothing and are named on stderr. A throw goes to `onFailure` where one is supplied and otherwise
 * fails open, except a throw that holds a guarded hook closed.
 *
 * @template Id The identifiers the registry holds.
 *
 * @param {string | undefined} id The hook's identifier, as the settings command passes it.
 * @param {RunHookOptions<Id>} options The process the hook runs in, and the registry and loaders.
 *
 * @returns {Promise<boolean>}
 *   Whether a hook was dispatched, false for an unknown identifier or a hook with no loader. The
 *   entry acknowledges a run from the last commit only for a dispatched hook.
 */
export const runHook = async <Id extends string>(
  id: string | undefined,
  options: RunHookOptions<Id>,
): Promise<boolean> => {
  if (!options.hooks.isId(id)) {
    process.stderr.write(`unknown hook id: ${String(id)}\n`);
    return false;
  }
  try {
    return await dispatchHook(id, options);
  } catch (error) {
    if (options.onFailure === undefined) {
      process.stderr.write(`${id} failed open: ${String(error)}\n`);
    } else {
      options.onFailure(error);
    }
    return true;
  }
};

/**
 * Holds a Claude Code hook closed in a worktree that cannot resolve the hook's packages from its
 * own tree, rather than letting it run the primary checkout's packages or fail open.
 *
 * Only Node builtins and relative paths are imported, because the module runs before an install,
 * when nothing the worktree resolves by name can be trusted.
 */
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { ModuleHooks } from 'node:module';

import { field, readStdin, stringField } from '../../../lib/src/claude-hooks.mts';
import { ManagedWorktreesPrefix } from '../../../monorepo/src/config/worktrees.mts';

import { fenceRootOf } from './fence/reconcile.mts';

/**
 * Defines the `code` on the error a hook's import raises when it resolves into the fence, so a
 * lookup that climbed out of the worktree is told apart from any other failure.
 */
export const FenceErrorCode = 'ERR_RESOLVED_OUTSIDE_WORKTREE';

/**
 * Defines the command that seeds a worktree with no `node_modules` from the primary checkout.
 */
export const SeedCommand = 'node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts';

const InstallCommand = 'yarn install';

/**
 * Defines the commands a held guard still lets through, so a session can repair the worktree that
 * holds it.
 */
export const RepairCommands: readonly string[] = [
  SeedCommand,
  `${SeedCommand} --install`,
  InstallCommand,
];

/**
 * Defines what a held hook does with the call it was sent.
 *
 * Only a `PreToolUse` hook blocks: exit 2 there stops one tool call, where at `Stop` it would keep
 * the turn running indefinitely and at a prompt event it would discard what the developer typed.
 * Every other event reports the hold as a hook error, which the harness shows without blocking.
 */
export type Hold = 'allow' | 'block' | 'report';

const ExitCodes: Record<Hold, number> = { allow: 0, block: 2, report: 1 };

const UnseededReason =
  'this worktree has no node_modules of its own, so its packages would resolve from the primary ' +
  `checkout. Run '${SeedCommand}' from the worktree root, or '${InstallCommand}'.`;

const mainRootOf = (checkoutRoot: string): null | string => {
  const at = checkoutRoot.indexOf(`/${ManagedWorktreesPrefix}`);
  return at === -1 ? null : checkoutRoot.slice(0, at);
};

/**
 * Checks whether a checkout is a managed worktree with no `node_modules` of its own.
 *
 * A primary checkout with no install is left to fail open: holding it would block the
 * `yarn install` that repairs it, and nothing above it can be reached.
 */
export const isUnseededWorktree = (checkoutRoot: string): boolean =>
  mainRootOf(checkoutRoot) !== null && !existsSync(join(checkoutRoot, 'node_modules'));

/**
 * Checks whether an error is the one a hook's import raises when it resolves into the fence.
 */
export const isFenceError = (error: unknown): boolean =>
  error instanceof Error && field(error, 'code') === FenceErrorCode;

/**
 * Registers a resolve hook that fails any import or `require` resolving into the fence.
 *
 * The check is made at resolution because a named import from a stand-in fails while the module
 * graph is linked, before the stand-in's own throw runs, with a `SyntaxError` that does not name
 * the fence.
 */
const guardFence = (mainRoot: string): ModuleHooks => {
  const { href } = pathToFileURL(`${fenceRootOf(mainRoot)}/`);
  return registerHooks({
    resolve: (specifier, context, nextResolve) => {
      const resolved = nextResolve(specifier, context);
      if (resolved.url.startsWith(href)) {
        throw Object.assign(
          new Error(
            `"${specifier}" is not installed in this worktree: it resolved to the fence under ` +
              '.claude/worktrees/node_modules, where CI would find nothing',
          ),
          { code: FenceErrorCode },
        );
      }
      return resolved;
    },
  });
};

/**
 * Decides what a held hook does with the payload it was sent.
 *
 * @param {unknown} payload The hook's parsed payload, or `null` where it could not be read.
 */
export const holdFor = (payload: unknown): Hold => {
  if (stringField(payload, 'hook_event_name') !== 'PreToolUse') {
    return 'report';
  }
  const command = stringField(field(payload, 'tool_input'), 'command')?.trim();
  return command !== undefined && RepairCommands.includes(command) ? 'allow' : 'block';
};

/**
 * Parses the payload a hook read from stdin, reporting on stderr where it is not JSON.
 *
 * @returns {unknown} The parsed payload, or null where it could not be parsed.
 */
export const parseHookPayload = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch (error) {
    process.stderr.write(`The hook payload could not be parsed: ${String(error)}\n`);
    return null;
  }
};

interface HoldClosedOptions {
  readonly onHold: (status: number) => void;
  /**
   * The hook's parsed payload, or null where it could not be read.
   */
  readonly payload: unknown;
  readonly reason: string;
}

const holdClosed = (hook: string, { onHold, payload, reason }: HoldClosedOptions): void => {
  const hold = holdFor(payload);
  if (hold !== 'allow') {
    process.stderr.write(`${hook} is held closed: ${reason}\n`);
  }
  onHold(ExitCodes[hold]);
};

const setExitCode = (status: number): void => {
  process.exitCode = status;
};

/**
 * Defines the checkout a guarded hook runs in, its payload, and the receivers of its failure and
 * its hold.
 */
export interface GuardedRunOptions {
  readonly checkoutRoot: string;
  /**
   * The stream the payload arrives on, read only where the hook is held and no payload was given.
   *
   * @default process.stdin
   */
  readonly input?: NodeJS.ReadableStream;
  /**
   * The receiver of what `run` throws, supplied in place of the report that the hook failed open.
   * An error that holds the hook closed never reaches it.
   */
  readonly onFailure?: ((error: unknown) => void) | undefined;
  /**
   * The receiver of the exit status a held hook is given, supplied in place of setting the exit
   * status of the process.
   */
  readonly onHold?: ((status: number) => void) | undefined;
  /**
   * The payload a caller has already read from stdin, or null where it could not be parsed, which a
   * hold is decided from in place of reading `input`.
   */
  readonly payload?: unknown;
}

/**
 * Runs a hook's module, or holds the hook closed where its checkout is a worktree that cannot
 * resolve the module's packages itself.
 *
 * Any other failure goes to `onFailure` where one is supplied, and otherwise fails open, per the
 * hook contract in `docs/wiki/reference/ai/settings/hooks/contract.md`.
 */
export const runGuarded = async (
  hook: string,
  run: () => Promise<void>,
  {
    checkoutRoot,
    input = process.stdin,
    onFailure,
    onHold = setExitCode,
    payload,
  }: GuardedRunOptions,
): Promise<void> => {
  const heldPayload = async (): Promise<unknown> =>
    payload === undefined ? parseHookPayload(await readStdin(input)) : payload;

  if (isUnseededWorktree(checkoutRoot)) {
    holdClosed(hook, { onHold, payload: await heldPayload(), reason: UnseededReason });
    return;
  }
  const mainRoot = mainRootOf(checkoutRoot);
  const fenceGuard = mainRoot === null ? null : guardFence(mainRoot);
  try {
    await run();
  } catch (error) {
    if (isFenceError(error)) {
      holdClosed(hook, { onHold, payload: await heldPayload(), reason: String(error) });
      return;
    }
    if (onFailure === undefined) {
      process.stderr.write(`${hook} failed open: ${String(error)}\n`);
    } else {
      onFailure(error);
    }
  } finally {
    fenceGuard?.deregister();
  }
};

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { text as streamText } from 'node:stream/consumers';

import type { SeedContext } from '../../seeding/context.mts';

import { ManagedWorktreesPrefix } from '../../../../../monorepo/src/config/worktrees.mts';
import { parseWorktrees } from '../../list.mts';
import { primaryWorktreeOf, readGitIn, resolveRoots } from '../../seeding/context.mts';
import { KeptLocalLine, LocalChangeLine, syncLocalCorpus } from '../../seeding/local-corpus.mts';
import { main, SeedFailureLine } from '../../seeding/seed.mts';

/**
 * Defines what a Claude Code hook payload tells the seeding.
 */
export interface HookTarget {
  /**
   * The subagent's id, present only where the hook fired for a subagent.
   */
  readonly agentId?: string;
  readonly cwd: string;
  readonly event: string;
}

const AgentIdPattern = /^[\w-]+$/;

/**
 * Reads the seeding's target out of a hook payload, without a schema library, since a worktree this
 * runs in has no `node_modules` to load one from.
 *
 * @returns {HookTarget | null} The target, or null where the payload names no directory or event.
 */
export const hookTargetOf = (raw: string): HookTarget | null => {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof payload !== 'object' || payload === null) {
    return null;
  }
  const cwd: unknown = Reflect.get(payload, 'cwd');
  const event: unknown = Reflect.get(payload, 'hook_event_name');
  const agentId: unknown = Reflect.get(payload, 'agent_id');
  if (typeof cwd !== 'string' || typeof event !== 'string') {
    return null;
  }
  return typeof agentId === 'string' && AgentIdPattern.test(agentId)
    ? { agentId, cwd, event }
    : { cwd, event };
};

const describeSeed = (seeded: readonly string[], mainRoot: string): string => {
  const noun = seeded.length === 1 ? 'path' : 'paths';
  const modules = seeded.includes('node_modules') ? ', node_modules among them' : '';
  return (
    `setup-worktree seeded this worktree from the primary checkout at ${mainRoot} before this ` +
    `session used it: ${String(seeded.length)} gitignored ${noun}${modules}.`
  );
};

/**
 * Defines what the session is told after the hook seeds `node_modules`, which it cannot install
 * over itself: the hook's output has to be its JSON alone, and its timeout would kill an install
 * partway, leaving a half-linked tree.
 */
const InstallNotice =
  "This worktree's node_modules was cloned from the primary checkout, so it holds what the " +
  'primary last installed rather than what this branch declares. Run `yarn install` here now, ' +
  'before a typecheck, a suite, a lint or a build.';

const FinishSeedNotice =
  "Nothing that failed was left in place. Run 'node " +
  "tooling/github/src/worktrees/scripts/setup-worktree/exec.mts' here to retry the seed, or " +
  "'yarn install' here where the same entry fails again.";

const SyncLocalNotice =
  "Run 'node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local' here to " +
  'retry.';

const keptLocalNotice = (kept: readonly string[], mainRoot: string): string =>
  `setup-worktree kept ${String(kept.length)} local ${kept.length === 1 ? 'entry' : 'entries'} ` +
  `this worktree edited or wrote itself, which the primary checkout at ${mainRoot} differs from ` +
  `or lacks: ${kept.join(', ')}. The primary checkout is the one writer of the local corpus, so ` +
  "each is carried there with 'yarn worktrees:sync --carry --worktree <name> --path <path>', or " +
  'discarded with --discard in its place.';

/**
 * Brings an already seeded worktree's local corpus level with the primary's, and composes what the
 * session should be told about it.
 *
 * A local rule is edited in the primary, and the worktree holds copies of the local rules, so
 * without this a session in a worktree follows the version it was seeded with until someone thinks
 * to run `--sync-local`.
 */
const localRefreshReport = (context: SeedContext, mainRoot: string): null | string => {
  const changed: string[] = [];
  const kept: string[] = [];
  const failures: string[] = [];
  syncLocalCorpus({
    ...context,
    output: {
      stderr: line => failures.push(line),
      stdout: line => {
        if (LocalChangeLine.test(line)) {
          changed.push(line);
        }
        if (KeptLocalLine.test(line)) {
          kept.push(line.slice('  ! '.length));
        }
      },
    },
  });
  const notices = [
    ...(changed.length > 0
      ? [
          `setup-worktree brought this worktree's local corpus level with the primary checkout ` +
            `at ${mainRoot}: ${String(changed.length)} local ` +
            `${changed.length === 1 ? 'entry' : 'entries'} added, refreshed or removed.`,
        ]
      : []),
    ...(kept.length > 0 ? [keptLocalNotice(kept, mainRoot)] : []),
    ...(failures.length > 0 ? [[...failures, SyncLocalNotice].join('\n')] : []),
  ];
  return notices.length > 0 ? notices.join('\n\n') : null;
};

/**
 * Seeds the worktree a hook fired in where it has no `node_modules` yet, refreshes its local corpus
 * where it has, and composes what the session should be told about either.
 *
 * A worktree that already has `node_modules` was seeded or installed before, and its own install
 * owns the dependencies from then on, so only the local corpus is brought level there; the primary
 * checkout is never touched.
 */
export const hookReport = (context: SeedContext): null | string => {
  const roots = resolveRoots(context);
  if (roots.worktreeRoot === roots.mainRoot) {
    return null;
  }
  if (existsSync(join(roots.worktreeRoot, 'node_modules'))) {
    return localRefreshReport(context, roots.mainRoot);
  }
  const seeded: string[] = [];
  const failures: string[] = [];
  main({
    ...context,
    output: {
      stderr: line => failures.push(line),
      stdout: line => {
        if (line.startsWith('  + ')) {
          seeded.push(line.slice('  + '.length));
        }
      },
    },
  });
  const retryNotice = failures.includes(SeedFailureLine) ? [FinishSeedNotice] : [];
  const notices = [
    ...(seeded.length > 0 ? [describeSeed(seeded, roots.mainRoot)] : []),
    ...(failures.length > 0 ? [[...failures, ...retryNotice].join('\n')] : []),
    ...(seeded.includes('node_modules') ? [InstallNotice] : []),
  ];
  return notices.length > 0 ? notices.join('\n\n') : null;
};

/**
 * Defines the prefix Claude Code gives the worktree it creates for a subagent isolated in one,
 * ahead of the subagent's id.
 *
 * Observed in the installed Claude Code build rather than documented, so a build that names the
 * worktree differently leaves the fallback in {@link hookReportFor} finding nothing.
 */
const AgentWorktreePrefix = 'agent-';

/**
 * Resolves the worktree Claude Code created for a subagent, from the repository's worktree list.
 *
 * @param {string} porcelain The output of `git worktree list --porcelain`.
 * @param {string} agentId The subagent's id, as the hook payload names it.
 *
 * @returns {null | string} The worktree's root, or null where no listed worktree carries that name.
 */
export const agentWorktreeOf = (porcelain: string, agentId: string): null | string => {
  const candidate = join(
    primaryWorktreeOf(porcelain),
    ManagedWorktreesPrefix,
    `${AgentWorktreePrefix}${agentId}`,
  );
  return parseWorktrees(porcelain).some(({ path }) => path === candidate) ? candidate : null;
};

/**
 * Seeds the worktree a hook fired for and composes what the session should be told about it, trying
 * the payload's `cwd` first and, for a hook fired for a subagent, that subagent's worktree.
 *
 * Claude Code documents that the `cwd` follows a session into a worktree it enters, and does not
 * say whether a `SubagentStart` hook for a subagent isolated in a worktree receives that worktree
 * or the parent's checkout. Where the `cwd` needs no seed, the subagent's own worktree is tried, so
 * the seed lands under either answer.
 */
export const hookReportFor = (
  target: HookTarget,
  contextIn: (cwd: string) => SeedContext,
): null | string => {
  const context = contextIn(target.cwd);
  const report = hookReport(context);
  if (report !== null || target.agentId === undefined) {
    return report;
  }
  const worktree = agentWorktreeOf(
    context.git(['worktree', 'list', '--porcelain']),
    target.agentId,
  );
  return worktree === null ? null : hookReport(contextIn(worktree));
};

/**
 * Serializes a report as the output a hook hands Claude Code, which adds it to the context of the
 * session or the subagent the hook fired for.
 */
export const hookOutput = (event: string, report: string): string =>
  JSON.stringify({ hookSpecificOutput: { additionalContext: report, hookEventName: event } });

/* istanbul ignore next -- the process shell: it reads the real stdin and writes what
   `hookReportFor` and `hookOutput` return, both covered directly. Permanent: the suite hands a
   module no stdin. */
/**
 * Runs the seeding as a Claude Code hook, never failing the event it fired on.
 */
export const runHook = async (): Promise<void> => {
  try {
    const target = hookTargetOf(await streamText(process.stdin));
    if (target === null) {
      return;
    }
    const report = hookReportFor(target, cwd => ({
      env: process.env,
      git: readGitIn(cwd),
      output: {
        stderr: line => process.stderr.write(`${line}\n`),
        stdout: line => process.stdout.write(`${line}\n`),
      },
    }));
    if (report !== null) {
      process.stdout.write(hookOutput(target.event, report));
    }
  } catch (error) {
    process.stderr.write(`setup-worktree: the seeding hook failed open: ${String(error)}\n`);
  }
};

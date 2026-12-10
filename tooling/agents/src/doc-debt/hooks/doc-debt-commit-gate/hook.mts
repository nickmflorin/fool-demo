import { stdout } from '@larder/node-lib/output/stdout';
import { workTreeRootOrNull } from '@tooling/github/checkouts';
import type { CommitInvocationScope } from '@tooling/github/git';
import { BuiltinGitSubcommands, GitInvocation, gitOrNull, linesOf } from '@tooling/github/git';
import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, field, settingOr, stringField } from '@tooling/lib/claude-hooks';
import { ShellCommand } from '@tooling/lib/shell';

import type { DocDebtEntry } from '../../ledger.mts';

import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { docDebtOf } from '../../ledger.mts';

const PathspecSeparator = '--';

/**
 * Defines the `git diff` arguments that list changed files, deleted files excluded.
 *
 * A deleted file's debt can never be swept, so it must not block the commit.
 */
const ChangedNamesArgs = ['diff', '--name-only', '--diff-filter=d'] as const;

const commitShapesOf = (calls: readonly GitInvocation[]): CommitInvocationScope[] =>
  calls.flatMap(call => {
    if (call.hiddenBy !== null) {
      stdout.warn(
        `The doc-debt-commit-gate hook cannot tell which checkout \`git ${call.subcommand}\` ` +
          `${call.hiddenBy} runs in, so it is not gated`,
      );
      return [];
    }
    const commit = call.expanded();
    return commit?.subcommand === 'commit' ? [commit.commitScope] : [];
  });

const noteUngated = (args: readonly string[]): void => {
  stdout.warn(
    `The doc-debt-commit-gate hook could not run git ${args.join(' ')}, so the commit is not gated`,
  );
};

const namesOf = (args: readonly string[], cwd: string): null | string[] => {
  const output = gitOrNull(args, { cwd });
  if (output === null) {
    noteUngated(args);
    return null;
  }
  return linesOf(output);
};

/**
 * Lists the files a commit with the given {@link CommitInvocationScope} carries, or null where a
 * git call failed.
 *
 * Pathspecs matching nothing are read as no pathspecs, so that a stray `--` inside a quoted message
 * cannot let a commit through. A file deleted in the working tree or the index is left out, because
 * its debt can never be swept.
 */
const carriedPathsOf = (shape: CommitInvocationScope): null | string[] => {
  const staged = namesOf([...ChangedNamesArgs, '--cached'], shape.directory);
  const named =
    shape.pathspecs.length === 0
      ? []
      : namesOf(
          [...ChangedNamesArgs, 'HEAD', PathspecSeparator, ...shape.pathspecs],
          shape.directory,
        );
  const unstaged = shape.all ? namesOf(ChangedNamesArgs, shape.directory) : [];
  if (staged === null || named === null || unstaged === null) {
    return null;
  }
  const indexed = named.length > 0 && !shape.include ? [] : staged;
  return [...indexed, ...named, ...unstaged];
};

/**
 * Lists, sorted and once each, the files the commits in a command carry that the ledger owes prose
 * on in each commit's own checkout, or null where any git call failed.
 *
 * A ledger line with no checkout recorded is owed in every checkout. One failure, resolving a
 * checkout's top level included, leaves the carried set unknown, so the whole command goes ungated
 * rather than being gated on the part that could be read.
 */
const blockingPathsOf = (
  commits: readonly CommitInvocationScope[],
  entries: readonly DocDebtEntry[],
): null | string[] => {
  const blocking: string[] = [];
  for (const commit of commits) {
    const toplevel = workTreeRootOrNull(commit.directory);
    if (toplevel === null) {
      noteUngated(['rev-parse', '--show-toplevel']);
      return null;
    }
    const paths = carriedPathsOf(commit);
    if (paths === null) {
      return null;
    }
    const owed = new Set(
      entries
        .filter(entry => (entry.checkoutRoot ?? '') === '' || entry.checkoutRoot === toplevel)
        .map(entry => entry.repoPath),
    );
    blocking.push(...paths.filter(path => owed.has(path)));
  }
  return [...new Set(blocking)].toSorted();
};

/**
 * Reports whether the payload comes from the main thread rather than a subagent.
 *
 * Only the main thread sweeps doc debt, so a subagent's denial sends the commit back to the session
 * that dispatched it rather than naming the sweep.
 */
const isMainThread = (payload: unknown): boolean => {
  const agentId = stringField(payload, 'agent_id');
  return agentId === undefined || agentId === '';
};

const reasonFor = (payload: unknown, cwd: string): null | string => {
  const sessionId = stringField(payload, 'session_id');
  const command = stringField(field(payload, 'tool_input'), 'command');
  if (sessionId === undefined || sessionId === '' || command === undefined) {
    return null;
  }
  const calls = GitInvocation.allIn(command, { cwd }).filter(
    call => call.subcommand === 'commit' || !BuiltinGitSubcommands.has(call.subcommand),
  );
  if (calls.length === 0) {
    return null;
  }
  const options = sentinelOptionsOf(payload);
  const entries = docDebtOf(options);
  if (entries.length === 0) {
    return null;
  }
  const shapes = commitShapesOf(calls);
  const blocking = blockingPathsOf(
    ShellCommand.parse(command).isExact
      ? shapes
      : shapes.map(shape => ({ ...shape, include: true })),
    entries,
  );
  if (blocking === null || blocking.length === 0) {
    return null;
  }
  const guidance = isMainThread(payload)
    ? `Read the ledger with: yarn rules:doc-debt --session ${options.sessionId}. Sweep it with ` +
      '/ai-sweeping-doc-debt before committing. `DOC_DEBT_COMMIT_GATE_MODE=warn` lets the commit ' +
      'through with this notice instead.'
    : 'Leave this commit to the session that dispatched you: it sweeps the doc debt before it ' +
      'commits.';
  return (
    `DOC DEBT: this commit carries ${String(blocking.length)} file(s) that code agents left ` +
    `owing prose: ${blocking.join(', ')}. ${guidance}`
  );
};

/**
 * Refuses a commit, from the main thread or a subagent, that carries a file the session's doc-debt
 * ledger still owes prose on in that checkout.
 *
 * A background agent's `Agent` call returns as soon as the agent launches, before it has written
 * anything, so `doc-debt-notice` never sees that agent's debt and the commit is the last point at
 * which it can be caught. Only a file the commit carries blocks it, because work is committed piece
 * by piece while background agents still hold other files.
 *
 * A call after `cd`, `pushd` or `popd`, with `--git-dir` or `--work-tree`, or after a `GIT_DIR` or
 * `GIT_WORK_TREE` assignment is let through with a note on stderr, because the checkout it runs in
 * cannot be known without running the command.
 */
export const hook: Hook = (payload, context) => {
  const setting = settingOr(context.mode, 'deny');
  if (setting === 'off') {
    return null;
  }
  const reason = reasonFor(payload, context.cwd);
  if (reason === null) {
    return null;
  }
  return setting === 'warn' ? advice(reason) : denial(reason);
};

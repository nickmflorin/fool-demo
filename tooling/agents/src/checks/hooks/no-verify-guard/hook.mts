import { GitInvocation } from '@tooling/github/git';
import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, field, settingOr, stringField } from '@tooling/lib/claude-hooks';

const GuardedSubcommand = Object.freeze({
  Commit: 'commit',
  Push: 'push',
  Rebase: 'rebase',
} as const);

type GuardedSubcommand = (typeof GuardedSubcommand)[keyof typeof GuardedSubcommand];

const GuardedSubcommands = Object.values(GuardedSubcommand);

const SkippedBy = {
  commit:
    '.husky/pre-commit and .husky/commit-msg, and with them the at-commit cells of ' +
    'checks.config.mts and the commit message check',
  push: '.husky/pre-push, and with it the at-push cells of checks.config.mts and the Git LFS guard',
  rebase: 'the pre-rebase hook, where one is installed',
} as const satisfies Record<GuardedSubcommand, string>;

const isGuardedSubcommand = (subcommand: string): subcommand is GuardedSubcommand =>
  GuardedSubcommands.includes(subcommand as GuardedSubcommand);

/**
 * Defines the long options of `git commit` that take the next token as their value, which the scan
 * steps over: a message reading `drop --no-verify` is a message, and nothing is being skipped.
 */
const ValuedCommitOptions = ['--message', '--file', '--reuse-message', '--reedit-message'];

/**
 * Defines the short options of `git commit` that take a value, either as the rest of their cluster
 * or as the next token.
 */
const ValuedCommitShortOptions = new Set(['m', 'F', 'C', 'c', 't']);

const ShortOptionCluster = /^-[A-Za-z]+$/;

const clusterOf = (arg: string): { readonly skips: boolean; readonly takesValue: boolean } => {
  const letters = [...arg.slice(1)];
  for (const [index, letter] of letters.entries()) {
    if (letter === 'n') {
      return { skips: true, takesValue: false };
    }
    if (ValuedCommitShortOptions.has(letter)) {
      return { skips: false, takesValue: index === letters.length - 1 };
    }
  }
  return { skips: false, takesValue: false };
};

/**
 * Reads whether a `git commit` argument list carries `-n`, on its own or inside a cluster such as
 * `-nm`, stepping over the value every valued option takes so a message mentioning the flag is
 * never read as the flag.
 */
const commitSkipsHooks = (args: readonly string[]): boolean => {
  let valuePending = false;
  for (const arg of args) {
    if (valuePending) {
      valuePending = false;
      continue;
    }
    if (arg === '--') {
      return false;
    }
    if (arg === '--no-verify') {
      return true;
    }
    if (ValuedCommitOptions.includes(arg)) {
      valuePending = true;
      continue;
    }
    if (!ShortOptionCluster.test(arg)) {
      continue;
    }
    const cluster = clusterOf(arg);
    if (cluster.skips) {
      return true;
    }
    valuePending = cluster.takesValue;
  }
  return false;
};

/**
 * Decides whether a git invocation skips its hooks.
 *
 * Git reads `-n` as `--no-verify` on a commit and as `--dry-run` on a push.
 */
const skipsHooks = (invocation: GitInvocation): boolean =>
  invocation.subcommand === 'commit'
    ? commitSkipsHooks(invocation.operands)
    : invocation.operands.includes('--no-verify');

const ChecksOffAssignment = 'CHECKS=off';

const ChecksOffEscapeToken = /# checks-off-ok\s*$/;

const guardedSubcommandsWhere = (
  invocations: readonly GitInvocation[],
  matches: (invocation: GitInvocation) => boolean,
): GuardedSubcommand[] => [
  ...new Set(
    invocations.flatMap(invocation =>
      isGuardedSubcommand(invocation.subcommand) && matches(invocation)
        ? [invocation.subcommand]
        : [],
    ),
  ),
];

const checksOffReasonFor = (
  command: string,
  invocations: readonly GitInvocation[],
): null | string => {
  if (ChecksOffEscapeToken.test(command)) {
    return null;
  }
  const switchedOff = guardedSubcommandsWhere(invocations, invocation =>
    invocation.assignments.includes(ChecksOffAssignment),
  );
  if (switchedOff.length === 0) {
    return null;
  }
  const skips = switchedOff
    .map(subcommand => `\`${ChecksOffAssignment} git ${subcommand}\` skips every check it runs`)
    .join('; ');
  return (
    `no-verify-guard: ${skips}. A failed or refused check is never a reason to turn the checks ` +
    'off: fix what the check reported and run it again without CHECKS=off. The admitted ' +
    "uses are a bulk-sweep skill's own commit step (refactoring-at-scale, refining-documentation " +
    "and the skills under them), the integration-batch skill's own commits, pushes and " +
    'rebases, or a developer who asked for it by name, and that command ends with ' +
    '`# checks-off-ok`. A check that must not run is turned off by its cell in ' +
    'checks.config.local.mts, by the machine owner.'
  );
};

const noVerifyReasonFor = (invocations: readonly GitInvocation[]): null | string => {
  const skipped = guardedSubcommandsWhere(invocations, skipsHooks);
  if (skipped.length === 0) {
    return null;
  }
  const skips = skipped
    .map(subcommand => `\`git ${subcommand} --no-verify\` skips ${SkippedBy[subcommand]}`)
    .join('; ');
  return (
    `no-verify-guard: ${skips}. Run it without --no-verify, and fix what a check reports. A ` +
    'check that must not run is turned off by its cell in checks.config.local.mts, by the ' +
    'machine owner. The schedule is docs/wiki/reference/workflows/checks/schedule/index.md.'
  );
};

/**
 * Answers a `git commit`, `git push` or `git rebase` that skips its hooks or runs with
 * `CHECKS=off`.
 *
 * A call that skips its hooks is answered by the posture `NO_VERIFY_GUARD_MODE` sets, and a call
 * run with `CHECKS=off` is denied in every mode but `off` unless its command ends with
 * `# checks-off-ok`.
 */
export const hook: Hook = (payload, context) => {
  const setting = settingOr(context.mode, 'warn');
  if (setting === 'off') {
    return null;
  }
  const command = stringField(field(payload, 'tool_input'), 'command');
  if (command === undefined) {
    return null;
  }
  const invocations = GitInvocation.allIn(command, { cwd: context.cwd });
  const checksOffReason = checksOffReasonFor(command, invocations);
  const noVerifyReason = noVerifyReasonFor(invocations);
  if (checksOffReason !== null) {
    return denial([checksOffReason, noVerifyReason].filter(reason => reason !== null).join(' '));
  }
  if (noVerifyReason === null) {
    return null;
  }
  return setting === 'deny' ? denial(noVerifyReason) : advice(noVerifyReason);
};

import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Hook, HookContext, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial, NoSession, settingOr } from '@tooling/lib/claude-hooks';
import type { ShellRun } from '@tooling/lib/shell';
import { commandNameOf, ShellCommand, shellQuote } from '@tooling/lib/shell';
import { BashInputSchema, ToolCallSchema } from '@tooling/monorepo/model/claude/schemas';
import {
  branchWrittenByGitHubTool,
  DefaultBranch,
  GitHubApiRequest,
} from '@tooling/monorepo/model/github/tool-calls';

import type { HomedGitInvocation, RepositoryGitInvocation } from '../../../git/index.mts';

import { GitInvocation } from '../../../git/index.mts';
import { Checkout } from '../../checkout.mts';

import { BranchLedger } from './ledger.mts';

/**
 * Defines a checkout found on a branch other than the one the session first saw it on.
 */
interface BranchDrift {
  readonly checkout: Checkout;
  /**
   * The branch the checkout is on now.
   */
  readonly current: string;
  /**
   * The branch the session first saw the checkout on.
   */
  readonly recorded: string;
}

/**
 * Defines what a call's landing on main is judged against beyond the call itself.
 */
interface MainLandingOptions {
  /**
   * The branch an earlier switch in the same command left the checkout on, null where that switch
   * left no branch that can be named, or undefined where no earlier switch moved the checkout.
   */
  readonly switchedTo: null | string | undefined;
}

const SwitchExemptionMarker = '# checkout-selection-ok';

const DetachedHeadLabel = 'a detached HEAD';

const MainBranch = 'main';

const MainBranchNames = new Set([MainBranch, `refs/heads/${MainBranch}`, DefaultBranch]);

const RulePath = '.claude/rules/workflow/checkout-selection.md';

const NoBranchRoute =
  'Work with no branch starts in a worktree cut from main, created with `git worktree add ' +
  '.claude/worktrees/<name> -b <branch> --no-track origin/main` and entered with EnterWorktree, ' +
  `then is committed there and pushed with \`git push -u origin <branch>\`. This is the rule in ` +
  `${RulePath}.`;

const ApiLandingReason =
  'checkout-selection: this call lands work on main through the GitHub API. Work reaches main ' +
  'only through a pull request, never through git or the API. Work with no branch starts in a ' +
  'worktree cut from main, created with `git worktree add .claude/worktrees/<name> -b <branch> ' +
  '--no-track origin/main` and entered with EnterWorktree, then is committed there, pushed with ' +
  `\`git push -u origin <branch>\` and opened as a pull request. This is the rule in ${RulePath}.`;

const TruncatedCallReason =
  'checkout-selection: this command nests wrappers deeper than the hook reads, so it cannot tell ' +
  `where its git or gh call lands. Run git directly, without the wrappers. This is the rule in ` +
  `${RulePath}.`;

const GitToolNames = new Set(['gh', 'git']);

const NestedWordSeparatorPattern = /[\s"'`;&|()$]+/;

const WordJoiner = '\0';

const DeepReadDepth = 32;

const PullRequestCheckoutPattern = /^gh\0pr\0(?:checkout|co)$/;

const isMainBranch = (branch: null | string): boolean =>
  branch !== null && MainBranchNames.has(branch);

const namesGitTool = (word: string): boolean =>
  word.split(NestedWordSeparatorPattern).some(part => GitToolNames.has(commandNameOf(part)));

const runsGitTool = ({ truncated, words }: ShellRun): boolean =>
  truncated
    ? words.some(namesGitTool)
    : words.slice(0, 1).some(word => GitToolNames.has(commandNameOf(word)));

const hidesGitToolCall = ({ directory, truncated, words }: ShellRun): boolean =>
  truncated &&
  ShellCommand.parse(words.map(shellQuote).join(' '))
    .runs({ cwd: directory, maxDepth: DeepReadDepth })
    .some(runsGitTool);

const isPullRequestCheckout = ({ words }: ShellRun): boolean =>
  PullRequestCheckoutPattern.test(
    [...words.slice(0, 1).map(commandNameOf), ...words.slice(1, 3)].join(WordJoiner),
  );

const mainLandingReasonFor = (root: string): string =>
  `checkout-selection: this call lands work on main in ${root}. Nothing is committed or pushed ` +
  `to main. ${NoBranchRoute}`;

const mainRefMoveReasonFor = (root: string): string =>
  `checkout-selection: this call moves the main branch in ${root} by hand. Main moves only when ` +
  'a pull request merges, never by a ref update, a branch rename or a forced branch reset. ' +
  NoBranchRoute;

const switchReasonFor = (checkout: Checkout): string =>
  `checkout-selection: this call moves the branch of ${checkout.root}, a primary checkout on ` +
  `${checkout.branch ?? DetachedHeadLabel}, and any uncommitted work in it would move to the ` +
  'other branch with it. Work belonging on another branch is done in a worktree for it: use ' +
  'EnterWorktree to move this session into that worktree, or `git worktree add ' +
  '.claude/worktrees/<name> <branch>` when none exists yet. A path restore is not a branch ' +
  'switch and is unaffected: `git checkout -- <path>`, `git checkout <ref> -- <path>` and `git ' +
  `restore\` all pass. This is the rule in ${RulePath}.`;

const driftDenialReasonFor = ({ checkout, current, recorded }: BranchDrift): string =>
  `checkout-selection: this call was stopped once, because ${checkout.root} is on ${current} and ` +
  `this session first saw it on ${recorded}. Repeating the call goes ahead on ${current}. If ` +
  `that is not the branch this work belongs on, move to a worktree for ${recorded} instead.`;

const driftAdviceReasonFor = ({ checkout, current, recorded }: BranchDrift): string =>
  `checkout-selection: ${checkout.root} is on ${current}, and this session first saw it on ` +
  `${recorded}. This commit or push lands on ${current}. If that is not where the work belongs, ` +
  `move to a worktree for ${recorded}.`;

const driftIn = (checkout: Checkout, ledger: BranchLedger): BranchDrift | null => {
  if (checkout.branch === null) {
    return null;
  }
  const recorded = ledger.baselineFor(checkout);
  return recorded === null || recorded === checkout.branch
    ? null
    : { checkout, current: checkout.branch, recorded };
};

const mainLandingReasonOf = (
  invocation: HomedGitInvocation,
  { switchedTo }: MainLandingOptions,
): null | string => {
  if (invocation.movesRef(MainBranch)) {
    return mainRefMoveReasonFor(invocation.checkout.root);
  }
  const judged = switchedTo === undefined ? invocation.checkout.branch : switchedTo;
  const landsOnMain =
    (judged === MainBranch && invocation.landsOn(judged)) ||
    invocation.pushesTo(MainBranch, { switchedTo });
  return landsOnMain ? mainLandingReasonFor(invocation.checkout.root) : null;
};

const firstMainLandingOf = (invocations: readonly RepositoryGitInvocation[]): null | string => {
  for (const { invocation, switchedTo } of invocations) {
    const reason = mainLandingReasonOf(invocation, { switchedTo });
    if (reason !== null) {
      return reason;
    }
  }
  return null;
};

const driftOf = (
  invocations: readonly HomedGitInvocation[],
  ledger: BranchLedger,
): BranchDrift | null => {
  const switchedRoots = new Set<string>();
  for (const invocation of invocations) {
    if (invocation.switchesBranch) {
      switchedRoots.add(invocation.checkout.root);
    } else if (
      (invocation.landsOnCurrentBranch || invocation.subcommand === 'push') &&
      !switchedRoots.has(invocation.checkout.root)
    ) {
      const drift = driftIn(invocation.checkout, ledger);
      if (drift !== null) {
        return drift;
      }
    }
  }
  return null;
};

const bashOutcomeOf = (
  command: string,
  { checkoutRoot, cwd, mode, session }: HookContext,
): HookOutcome => {
  if (
    GitHubApiRequest.allIn(command, { cwd }).some(request =>
      request.branchesWritten.some(isMainBranch),
    )
  ) {
    return denial(ApiLandingReason);
  }
  const runs = ShellCommand.parse(command).runs({ cwd });
  if (runs.some(hidesGitToolCall)) {
    return denial(TruncatedCallReason);
  }
  const home = Checkout.at(checkoutRoot);
  const pullRequestCheckouts = runs.flatMap(run => {
    if (!run.placed || !isPullRequestCheckout(run)) {
      return [];
    }
    const checkout = Checkout.containing(run.directory);
    return checkout?.isSameRepositoryAs(home) === true ? [checkout] : [];
  });
  const repositoryInvocations = GitInvocation.allInRepositoryOf(command, { cwd, home });
  const invocations = repositoryInvocations.map(({ invocation }) => invocation);
  const ledger =
    session === NoSession
      ? null
      : BranchLedger.at({
          directory: settingOr(
            process.env.CHECKOUT_SELECTION_STATE_DIR,
            join(tmpdir(), 'claude-checkout-selection'),
          ),
          session,
        });
  const cwdCheckout = Checkout.containing(cwd);
  if (ledger !== null) {
    for (const checkout of [
      ...(cwdCheckout?.isSameRepositoryAs(home) === true ? [cwdCheckout] : []),
      ...invocations.map(invocation => invocation.checkout),
    ]) {
      ledger.baselineFor(checkout);
    }
  }
  const drift = ledger === null ? null : driftOf(invocations, ledger);
  const mainLanding = firstMainLandingOf(repositoryInvocations);
  if (mainLanding !== null) {
    return denial(mainLanding);
  }
  const switchedCheckouts = [
    ...invocations.flatMap(invocation => (invocation.switchesBranch ? [invocation.checkout] : [])),
    ...pullRequestCheckouts,
  ];
  const switched = switchedCheckouts.find(checkout => checkout.isPrimary);
  const isExempt = command.trimEnd().endsWith(SwitchExemptionMarker);
  if (switched !== undefined && mode === 'deny' && !isExempt) {
    return denial(switchReasonFor(switched));
  }
  if (ledger !== null) {
    if (switched === undefined && drift !== null) {
      ledger.rebase(drift.checkout);
    }
    for (const checkout of switchedCheckouts) {
      ledger.forget(checkout);
    }
  }
  if (switched === undefined) {
    if (drift === null) {
      return null;
    }
    return mode === 'deny'
      ? denial(driftDenialReasonFor(drift))
      : advice(driftAdviceReasonFor(drift));
  }
  return advice(
    isExempt
      ? `${switchReasonFor(switched)} Marked as directly instructed, so it is not blocked.`
      : switchReasonFor(switched),
  );
};

/**
 * Answers a tool call by the checkout rule in `.claude/rules/workflow/checkout-selection.md`, the
 * first check that matches deciding the outcome:
 *
 * 1. **Work landing on main through GitHub**: a GitHub API call or MCP file write to main or the
 *    default branch, GraphQL `mergeBranch` into main and `updateRef` included, denied in every mode
 *    but `off` with no exemption
 * 2. **A command nesting wrappers past what the hook reads**: the words cut off at that depth are
 *    read again at a deeper depth, and the command is denied in every mode but `off` where that
 *    read runs git or gh, or is still cut off and names one, since the hook cannot tell where that
 *    call lands
 * 3. **Work landing on main through git**: a commit, merge, cherry-pick, revert or `am` on main, a
 *    pull, a rebase or a reset given a mode flag that brings other work onto main, a push to main,
 *    or a hand move of the main ref, denied in every mode but `off` with no exemption, each landing
 *    judged against the branch an earlier switch in the same command left the checkout on
 * 4. **A branch switch in a primary checkout**: denied under `deny`, advised under `warn`, and
 *    downgraded to a note by a trailing `# checkout-selection-ok`, with `gh pr checkout` and
 *    `gh pr co` counted as switches, since each moves the checkout's branch as `git checkout` does
 * 5. **A commit or push after the branch moved**: where the checkout is on a branch other than the
 *    one the session first saw it on, denied once under `deny` and advised under `warn`, with the
 *    checkout's starting branch reset either way, and skipped for a checkout switched earlier in
 *    the same command
 *
 * A landing carries the branch an earlier switch left because a switch in a linked worktree passes,
 * and nothing else stops `git switch main && git merge feat` there.
 *
 * Git aliases are expanded before a call is judged, and calls are read through wrappers, `sh -c`,
 * `eval` and command substitutions. A call in another repository's checkout, and any tool call but
 * Bash that writes no file to main through GitHub, passes.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const toolCall = ToolCallSchema.safeParse(payload);
  if (!toolCall.success) {
    return null;
  }
  if (toolCall.data.tool_name !== 'Bash') {
    return isMainBranch(
      branchWrittenByGitHubTool({
        toolInput: toolCall.data.tool_input,
        toolName: toolCall.data.tool_name,
      }),
    )
      ? denial(ApiLandingReason)
      : null;
  }
  const bashInput = BashInputSchema.safeParse(toolCall.data.tool_input);
  return bashInput.success ? bashOutcomeOf(bashInput.data.command, context) : null;
};

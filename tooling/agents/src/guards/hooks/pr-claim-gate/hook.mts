import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import type { PullRequestWriteTarget } from '@tooling/github/api';
import { pullRequestBranchUpdatesIn, pullRequestWritesIn } from '@tooling/github/api';
import { Checkout } from '@tooling/github/checkouts';
import type { IGitClient } from '@tooling/github/client';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { GitInvocation } from '@tooling/github/git';
import type { Hook, HookContext, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial, NoSession } from '@tooling/lib/claude-hooks';
import type { Result } from '@tooling/lib/errors';
import type {
  LiveSessionsUnreadableError,
  PullRequestWriteGateInput,
  WriteGateVerdict,
} from '@tooling/monorepo/model';
import {
  BranchSessions,
  LiveSessions,
  PullRequestWriteGate,
  WriteGateVerdictKind,
} from '@tooling/monorepo/model';
import { BashInputSchema, ToolCallSchema } from '@tooling/monorepo/model/claude/schemas';
import type { NumberedPullRequest } from '@tooling/monorepo/model/github/tool-calls';
import {
  branchWrittenByGitHubTool,
  DefaultBranch,
  GitHubApiRequest,
  pullRequestBranchUpdatedByGitHubTool,
  pullRequestWrittenByGitHubTool,
} from '@tooling/monorepo/model/github/tool-calls';

import type { z } from 'zod';

export type PrClaimGateGit = Pick<IGitClient, 'getBranchByWorktree' | 'getOriginRepositoryAt'>;

export interface PrClaimGateEnvironment {
  readonly gitAt: (checkoutRoot: string) => PrClaimGateGit;
  /**
   * The head branch of a pull request named by number, looked up in the call's working directory,
   * or null where none is found.
   *
   * For a pull request named by number the head branch is known only to GitHub, so finding it
   * takes a network call, and where that fails the call passes, because a missing lookup is no
   * evidence of another session writing to the branch.
   */
  readonly headBranchOf: (
    target: NumberedPullRequest,
    options: HeadBranchOfOptions,
  ) => null | string;
  readonly homeDirectory: string;
  readonly now: () => DateTime<true>;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
}

/**
 * Defines the directory a head branch lookup runs in.
 *
 * The `gh` call resolves its `{owner}/{repo}` placeholders from the process's working directory, so
 * a different directory reads a different repository.
 */
export interface HeadBranchOfOptions {
  readonly cwd: string;
}

interface PushWrite {
  readonly branches: readonly string[];
  readonly force: PullRequestWriteGateInput['force'];
}

const IntegrateCommand = 'yarn workspace @tooling/agents sessions:rescue';

const MainBranch = 'main';

const MainBranchNames = new Set([MainBranch, `refs/heads/${MainBranch}`, DefaultBranch]);

type ToolCall = z.infer<typeof ToolCallSchema>;

const pushesIn = (
  command: string,
  { checkoutRoot, cwd }: HookContext,
  { gitAt }: PrClaimGateEnvironment,
): PushWrite[] => {
  const candidates: Iterable<string> = {
    *[Symbol.iterator]() {
      for (const branch of gitAt(checkoutRoot).getBranchByWorktree().values()) {
        if (branch !== null) {
          yield branch;
        }
      }
    },
  };
  return GitInvocation.allInRepositoryOf(command, { cwd, home: Checkout.at(checkoutRoot) }).flatMap(
    ({ invocation, switchedTo }) =>
      invocation.pushForce === null
        ? []
        : [
            {
              branches: invocation.pushedBranchesAmong({ candidates, switchedTo }),
              force: invocation.pushForce,
            },
          ],
  );
};

const targetsWrittenBy = (
  toolCall: ToolCall,
  context: HookContext,
  environment: PrClaimGateEnvironment,
): readonly PullRequestWriteTarget[] => {
  if (toolCall.tool_name !== 'Bash') {
    const gitHubToolCall = { toolInput: toolCall.tool_input, toolName: toolCall.tool_name };
    const branch = branchWrittenByGitHubTool(gitHubToolCall);
    return [
      ...(branch === null ? [] : [{ branch }]),
      ...[
        pullRequestBranchUpdatedByGitHubTool(gitHubToolCall),
        pullRequestWrittenByGitHubTool(gitHubToolCall),
      ].flatMap(pullRequest => pullRequest ?? []),
    ];
  }
  const bashInput = BashInputSchema.safeParse(toolCall.tool_input);
  return bashInput.success
    ? [
        ...GitHubApiRequest.allIn(bashInput.data.command, { cwd: context.cwd }).flatMap(request =>
          request.branchesWritten.map(branch => ({ branch })),
        ),
        ...pushesIn(bashInput.data.command, context, environment).flatMap(({ branches }) =>
          branches.map(branch => ({ branch })),
        ),
        ...pullRequestBranchUpdatesIn(bashInput.data.command, { cwd: context.cwd }),
        ...pullRequestWritesIn(bashInput.data.command, { cwd: context.cwd }),
      ]
    : [];
};

const targetKeyOf = (target: PullRequestWriteTarget): string =>
  target.branch === undefined
    ? `${target.owner}/${target.repo}#${target.number}`
    : `branch ${target.branch}`;

const claimedBranchesOf = (
  targets: readonly PullRequestWriteTarget[],
  { cwd }: HookContext,
  { headBranchOf }: PrClaimGateEnvironment,
): readonly string[] => [
  ...new Set(
    [...new Map(targets.map(target => [targetKeyOf(target), target])).values()].flatMap(target => {
      const branch = target.branch ?? headBranchOf(target, { cwd });
      return branch === null || MainBranchNames.has(branch) ? [] : [branch];
    }),
  ),
];

const outcomeOf = (
  verdict: WriteGateVerdict,
  mode: HookContext['mode'],
  fallback: HookOutcome,
): HookOutcome => {
  switch (verdict.kind) {
    case WriteGateVerdictKind.Advise:
      return advice(verdict.text);
    case WriteGateVerdictKind.Deny:
      return mode === 'deny' ? denial(verdict.reason) : advice(verdict.reason);
    case WriteGateVerdictKind.Pass:
      return fallback;
  }
};

const forceOutcomeOf = (
  toolCall: ToolCall,
  context: HookContext,
  environment: PrClaimGateEnvironment,
): HookOutcome => {
  const bashInput =
    toolCall.tool_name === 'Bash' ? BashInputSchema.safeParse(toolCall.tool_input) : null;
  if (!bashInput?.success) {
    return null;
  }
  return (
    pushesIn(bashInput.data.command, context, environment)
      .map(({ branches, force }) =>
        outcomeOf(
          PullRequestWriteGate.of({
            force,
            integrateCommand: IntegrateCommand,
            ownerName: null,
            targetsMain:
              branches.length > 0 && branches.every(branch => MainBranchNames.has(branch)),
            writingSessionNames: [],
          }).verdict,
          context.mode,
          null,
        ),
      )
      .find(outcome => outcome !== null) ?? null
  );
};

const skippedEntriesAdviceOf = ({ skippedEntriesNotice }: LiveSessions): HookOutcome =>
  skippedEntriesNotice === null ? null : advice(`pr-claim-gate: ${skippedEntriesNotice}.`);

/**
 * Builds the claim gate hook over an environment, which returns the write gate's denial or advice
 * for each push and each pull request write a tool call makes.
 *
 * The hook denies only a force push to a branch other than main that pins no lease, whatever
 * sessions are live, and delivers that denial as advice under any mode but `deny`. A push that
 * names main beside another branch is judged as a push to the other branch.
 *
 * Where another session is writing on the branches the call writes, the hook advises instead,
 * naming the owner, the writing sessions and one rescue command for each written branch, each
 * carrying the session argument.
 */
export const createHook =
  (environment: PrClaimGateEnvironment): Hook =>
  (payload, context): HookOutcome => {
    if (context.mode === 'off') {
      return null;
    }
    const toolCall = ToolCallSchema.safeParse(payload);
    if (!toolCall.success) {
      return null;
    }
    const forceOutcome = forceOutcomeOf(toolCall.data, context, environment);
    if (forceOutcome !== null) {
      return forceOutcome;
    }
    const targets = targetsWrittenBy(toolCall.data, context, environment);
    const claimsBranch = targets.some(
      target => target.branch === undefined || !MainBranchNames.has(target.branch),
    );
    if (!claimsBranch || context.session === NoSession) {
      return null;
    }
    const live = environment.readLiveSessions(environment.homeDirectory);
    if (live.error !== undefined) {
      return advice(
        `pr-claim-gate: could not read the live sessions (${live.error.message}), so this call ` +
          'was not checked.',
      );
    }
    if (live.data.others(context.session).all.length === 0) {
      return skippedEntriesAdviceOf(live.data);
    }
    const branches = claimedBranchesOf(targets, context, environment);
    if (branches.length === 0) {
      return skippedEntriesAdviceOf(live.data);
    }
    const { ownerName, sessionNames = [] } = BranchSessions.ofLive({
      home: environment.homeDirectory,
      live: live.data,
      selfSessionId: context.session,
    }).holderOf({
      branches,
      git: environment.gitAt(context.checkoutRoot),
      live: live.data,
      now: environment.now(),
      selfSessionId: context.session,
    });
    return outcomeOf(
      PullRequestWriteGate.of({
        force: null,
        integrateCommand: branches
          .map(branch => `${IntegrateCommand} ${branch} --session "$CLAUDE_CODE_SESSION_ID"`)
          .join('; '),
        ownerName,
        targetsMain: false,
        writingSessionNames: sessionNames,
      }).verdict,
      context.mode,
      skippedEntriesAdviceOf(live.data),
    );
  };

/**
 * Defines the claim gate hook over the real `claude` CLI, home directory, clock, git and GitHub.
 *
 * A failed read of the live sessions lets the call through with advice that it was not checked,
 * because a missing reading is no evidence of another session writing to the branch.
 */
export const hook = createHook({
  gitAt: checkoutRoot => GitClient.at({ cwd: checkoutRoot }),
  headBranchOf: (target, { cwd }) => GitHubClient.at({ cwd }).getPullRequestHeadBranch(target),
  homeDirectory: homedir(),
  now: () => DateTime.utc(),
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
});

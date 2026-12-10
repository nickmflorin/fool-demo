import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { z } from 'zod';
import { checkoutRootOf, mainCheckoutOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { GitInvocation } from '@tooling/github/git';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { hookStateDir, stringField } from '@tooling/lib/claude-hooks';
import { AfterPushPolicy, StackedAfterPushSetting } from '@tooling/monorepo/config/pr-workflow';
import type { NoticedFeedbackGroup } from '@tooling/monorepo/model';
import {
  BaseConflict,
  BranchCoordination,
  BranchCoordinationEventKind,
  Lazy,
  LiveSessions,
  NoticedFeedback,
  OpenPullRequests,
  PullRequestStates,
  Repository,
} from '@tooling/monorepo/model';
import { ReviewLedger } from '@tooling/monorepo/model/github/reviews/ledger';
import type { AfterPushStack, FeedbackPoliciesByOrigin } from '@tooling/monorepo/model/pr-workflow';
import {
  AttentionCause,
  AttentionObligations,
  PullRequestAttention,
  PushedHeads,
} from '@tooling/monorepo/model/pr-workflow';

import type { AfterPushOptions, AttentionState, AttentionStateRequest } from './types.mts';

import { claimOnce, hasClaim } from '../../../sessions/index.mts';

const IntegrateCommand = 'yarn workspace @tooling/agents sessions:rescue';
const IntegrateSessionArgument = '--session "$CLAUDE_CODE_SESSION_ID"';

const ResponseSchema = z.object({ interrupted: z.boolean().optional() });

const PayloadSchema = z.object({
  cwd: z.string(),
  tool_input: z.object({ command: z.string() }),
  tool_name: z.literal('Bash'),
  tool_response: z.unknown().optional(),
});

/**
 * Builds the context a session receives after a Bash call that pushes: one notice for each branch
 * the push applied whose pull request, or the open pull requests stacked on it, call for a
 * reaction, or null where none does.
 *
 * A push from a subagent is handled like any other. A command that pushes without running
 * `git push` itself gets no notice, so a stack's own rebase pushes start no further reactions, as
 * the product decision on the stacked trigger requires.
 *
 * For each branch the push applied, the hook also records the obligations the notice carries and a
 * pushed event on the branch coordination ledger, where the push was forced or a session other than
 * the pushing one owns the pull request, ownership being compared by session id. The rescue command
 * the notice names carries the session argument.
 *
 * A branch the push's output shows refused gets no notice, and neither does any branch of a
 * command that was interrupted. Claude Code's Bash payload says whether the command was interrupted
 * and carries no exit code, so an interruption is the one failure read from the call itself.
 */
export const afterPushOutcomeOf = async (
  payload: unknown,
  options: AfterPushOptions,
): Promise<HookOutcome> => {
  const parsed = PayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return null;
  }
  const branches = GitInvocation.updatedBranchesIn(parsed.data.tool_input.command, {
    cwd: parsed.data.cwd,
  });
  if (branches.length === 0) {
    return null;
  }
  const root = options.checkoutRootOf(parsed.data.cwd);
  if (root === null) {
    return null;
  }
  const settings = await options.settingsOf(root);
  if (!settings.reactsAfterPush) {
    return null;
  }
  const remoteUrl = options.originUrlOf(root);
  const repository = remoteUrl === null ? null : gitHubRepositoryOf(remoteUrl);
  const claims = { sessionId: options.session, stateDir: options.stateDir };

  const untoldFeedbackOf = (
    number: number,
    policies: FeedbackPoliciesByOrigin,
  ): readonly NoticedFeedbackGroup[] => {
    if (repository === null) {
      return [];
    }
    const { noticed } = options.noticedFeedbackOf({
      coordinates: { owner: repository.owner, pullRequest: number, repo: repository.repository },
      policies,
      root,
    });
    if (noticed.error !== undefined) {
      return [];
    }
    const untold = noticed.data.without(
      noticed.data.ids.filter(id => hasClaim(`${number}-${id}`, claims)),
    );
    untold.actionableIds.forEach(id => claimOnce(`${number}-${id}`, claims));
    return untold.actionableGroups;
  };

  const pushedHeads = PushedHeads.of(
    [
      stringField(parsed.data.tool_response, 'stdout') ?? '',
      stringField(parsed.data.tool_response, 'stderr') ?? '',
    ].join('\n'),
    {
      commandFailed: ResponseSchema.safeParse(parsed.data.tool_response).data?.interrupted === true,
    },
  );
  const forced = GitInvocation.allIn(parsed.data.tool_input.command, {
    cwd: parsed.data.cwd,
  }).some(invocation => invocation.pushForce?.isForced === true);
  const stacksEnabled =
    settings.stackedPolicyOf(StackedAfterPushSetting.Rebase) !== AfterPushPolicy.Never;
  const readsStackedFeedback = Object.values(settings.stackedFeedbackPolicies).some(
    policy => policy !== AfterPushPolicy.Never,
  );
  const openPullRequests = new Lazy(() => options.openPullRequestsOf(root));

  const stackOf = (branch: string): AfterPushStack | null => {
    if (!stacksEnabled) {
      return null;
    }
    const { data, error } = openPullRequests.value;
    if (error !== undefined) {
      return null;
    }
    const stacked = data.stackedOn(branch);
    if (stacked.length === 0) {
      return null;
    }
    return {
      branch,
      previousHead: pushedHeads.previousHeadOf(branch),
      pullRequests: stacked.map(({ isDraft, number }) => ({
        feedback: readsStackedFeedback
          ? untoldFeedbackOf(number, settings.stackedFeedbackPolicies)
          : [],
        isDraft,
        number,
      })),
    };
  };

  const notices = branches.flatMap(branch => {
    if (!pushedHeads.appliedTo(branch)) {
      return [];
    }
    const pullRequest = options.pullRequestOf(branch, { remoteUrl: remoteUrl ?? undefined, root });
    if (pullRequest === null) {
      return [];
    }
    const state = options.attentionStateOf({ branch, number: pullRequest.number, root });
    const { notice, obligations } = PullRequestAttention.of({
      cause: AttentionCause.Push,
      ciTriggers: Repository.at(root).ciPullRequestTriggers,
      feedback:
        settings.noticesFeedback && pullRequest.isOpen
          ? untoldFeedbackOf(pullRequest.number, settings.feedbackPolicies)
          : [],
      integrateCommand: `${IntegrateCommand} ${branch} ${IntegrateSessionArgument}`,
      owner: state.owner,
      ownerName: state.ownerName,
      pullRequest,
      session: state.session,
      settings,
      stack: stackOf(branch),
      standing: state.standing,
    });
    if (obligations.length > 0) {
      options.obligationsOf({ branch, root }).record(obligations);
    }
    const oldHead = pushedHeads.previousHeadOf(branch);
    if ((forced || state.owner !== state.session) && oldHead !== null && state.headSha !== null) {
      options.ledgerOf({ branch, root }).record({
        forced,
        kind: BranchCoordinationEventKind.Pushed,
        newHead: state.headSha,
        oldHead,
        sessionId: options.session,
      });
    }
    return notice === null ? [] : [notice];
  });
  return notices.length === 0
    ? null
    : { additionalContext: notices.join('\n\n'), hookEventName: 'PostToolUse' };
};

const unknownAttentionStateOf = (session: string): AttentionState => ({
  headSha: null,
  owner: null,
  session,
  standing: { behind: null, conflict: BaseConflict.Unknown, conflictPaths: [] },
});

const attentionStateOf = (
  { number, root }: AttentionStateRequest,
  session: string,
): AttentionState => {
  const home = homedir();
  const live = LiveSessions.readFromCli({ home });
  if (live.error !== undefined) {
    return unknownAttentionStateOf(session);
  }
  const read = PullRequestStates.readAt({
    checkoutRoot: root,
    git: GitClient.at({ cwd: root }),
    github: GitHubClient.at({ cwd: root }),
    home,
    now: DateTime.utc(),
    numbers: [number],
    readLiveSessions: () => live,
    selfSessionId: session,
    sessions: Repository.at(root),
    warn: () => undefined,
  });
  const state = read.error === undefined ? read.data.states.members.at(0) : undefined;
  if (state === undefined) {
    return unknownAttentionStateOf(session);
  }

  const nameOf = (sessionId: string): string =>
    live.data.all.find(member => member.sessionId === sessionId)?.name ?? sessionId;
  return {
    headSha: state.head,
    owner: state.owner,
    ownerName: state.owner === null ? undefined : nameOf(state.owner),
    session,
    standing: {
      behind: state.behindBase,
      conflict: state.conflict,
      conflictPaths: state.conflictPaths,
    },
  };
};

export const hook: Hook = (payload, context) =>
  afterPushOutcomeOf(payload, {
    attentionStateOf: request => attentionStateOf(request, context.session),
    checkoutRootOf,
    ledgerOf: ({ branch, root }) =>
      BranchCoordination.at({
        branch,
        now: () => DateTime.utc(),
        primaryCheckoutRoot: mainCheckoutOf(root) ?? root,
      }),
    noticedFeedbackOf: ({ coordinates, policies, root }) =>
      NoticedFeedback.read({
        coordinates,
        policies,
        readLedger: key => ReviewLedger.readForOrUnreadable({ checkoutRoot: root, key }),
        source: GitHubClient.at({ cwd: root }),
      }),
    obligationsOf: ({ branch, root }) =>
      AttentionObligations.at({
        branch,
        primaryCheckoutRoot: mainCheckoutOf(root) ?? root,
        sessionId: context.session,
      }),
    openPullRequestsOf: root =>
      OpenPullRequests.readAll({ client: GitHubClient.at({ cwd: root }) }),
    originUrlOf: root => GitClient.at({ cwd: root }).getOriginUrl(),
    pullRequestOf: (branch, { remoteUrl, root }) =>
      GitHubClient.at({ cwd: root }).getBranchPullRequest({ branch, remoteUrl }),
    session: context.session,
    settingsOf: root =>
      Repository.at(root).prWorkflow({
        env: process.env,
        mainCheckoutRoot: mainCheckoutOf(root),
      }),
    stateDir: hookStateDir('claude-after-push', process.env.AFTER_PUSH_STATE_DIR),
  });

import type { PullRequestMerge } from '@tooling/github/api';
import {
  CheckoutRepositorySegments,
  pullRequestMergedByGitHubTool,
  pullRequestMergesIn,
} from '@tooling/github/api';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import type { Hook, HookContext, HookOutcome } from '@tooling/lib/claude-hooks';
import { advice, denial } from '@tooling/lib/claude-hooks';
import { GitHubTool } from '@tooling/monorepo/config/github-tools';
import { ClaudeHookId } from '@tooling/monorepo/config/hooks';
import { FeedbackInventory, MergeGate, MergeTarget } from '@tooling/monorepo/model';
import { BashInputSchema, ToolCallSchema } from '@tooling/monorepo/model/claude/schemas';

import type { MergeFeedbackGateEnvironment, MergeReadOptions } from './types.mts';
import type { z } from 'zod';

import { ReplyRoute, UnreadRoute } from './constants.mts';

const mergesOf = (
  { tool_input, tool_name }: z.infer<typeof ToolCallSchema>,
  { cwd }: HookContext,
): readonly PullRequestMerge[] => {
  if (tool_name === 'Bash') {
    const bashInput = BashInputSchema.safeParse(tool_input);
    return bashInput.success ? pullRequestMergesIn(bashInput.data.command, { cwd }) : [];
  }
  return tool_name === GitHubTool.MergePullRequest
    ? [{ target: pullRequestMergedByGitHubTool({ toolInput: tool_input, toolName: tool_name }) }]
    : [];
};

const refusalOf = (
  merge: PullRequestMerge,
  { gitHub, origin }: MergeReadOptions,
): null | string => {
  const target = MergeTarget.of(merge.target);
  const coordinates = target.coordinatesIn({
    gitHub,
    origin,
    placeholders: CheckoutRepositorySegments,
  });
  if (coordinates === null) {
    return `could not name ${target.name}. ${UnreadRoute}`;
  }
  const name = `${coordinates.owner}/${coordinates.repo}#${coordinates.pullRequest}`;
  const reading = FeedbackInventory.read({ coordinates, source: gitHub });
  if (reading.error !== undefined) {
    return `could not read the feedback on ${name} (${reading.error.message}). ${UnreadRoute}`;
  }
  const holds = MergeGate.feedbackHoldsOf(reading.data.inventory);
  return holds.length === 0
    ? null
    : [
        `${name} has feedback still waiting on a reply:`,
        ...holds.map(({ line }) => `- ${line}`),
        ReplyRoute,
      ].join('\n');
};

/**
 * Builds the hook that refuses a merge of a pull request whose review feedback still waits on a
 * reply, over the git and GitHub readers it is given.
 *
 * A merge whose pull request cannot be named, or whose feedback cannot be read, is refused as well,
 * because GitHub cannot undo a merge.
 */
export const createHook =
  (environment: MergeFeedbackGateEnvironment): Hook =>
  (payload, context): HookOutcome => {
    if (context.mode === 'off') {
      return null;
    }
    const toolCall = ToolCallSchema.safeParse(payload);
    if (!toolCall.success) {
      return null;
    }
    const merges = mergesOf(toolCall.data, context);
    if (merges.length === 0) {
      return null;
    }
    const originUrl = environment.gitAt(context.cwd).getOriginUrl();
    const options: MergeReadOptions = {
      gitHub: environment.gitHubAt(context.cwd),
      origin: originUrl === null ? null : gitHubRepositoryOf(originUrl),
    };
    const refusals = merges.flatMap(merge => {
      const refusal = refusalOf(merge, options);
      return refusal === null ? [] : [`${ClaudeHookId.MergeFeedbackGate}: ${refusal}`];
    });
    if (refusals.length === 0) {
      return null;
    }
    const reason = refusals.join('\n\n');
    return context.mode === 'deny' ? denial(reason) : advice(reason);
  };

/**
 * Defines the hook that refuses a merge of a pull request whose review feedback still waits on a
 * reply, reading git and GitHub at the tool call's working directory.
 */
export const hook = createHook({
  gitAt: cwd => GitClient.at({ cwd }),
  gitHubAt: cwd => GitHubClient.at({ cwd }),
});

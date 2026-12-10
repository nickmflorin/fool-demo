import { GitHubTool } from '@tooling/monorepo/config/github-tools';
import { GhPullRequestSubcommand } from '@tooling/monorepo/config/pull-requests/gh-invocations';
import type {
  GitHubToolCall,
  NumberedPullRequest,
} from '@tooling/monorepo/model/github/tool-calls';
import {
  GitHubApiRequest,
  GraphQlEndpoint,
  HttpMethod,
  pullRequestWrittenByGitHubTool,
} from '@tooling/monorepo/model/github/tool-calls';

import type { GhPullRequestTarget } from './gh-pull-request-invocations.mts';

import {
  AnyPullRequestMergeEndpoint,
  GraphQlMergeMutations,
  MergeReadDepth,
  NonMergingMergeFlags,
  PullRequestMergeEndpoint,
} from './constants.mts';
import { ghPullRequestInvocationsIn } from './gh-pull-request-invocations.mts';
import { NamedPullRequestSchema } from './schemas.mts';

/**
 * Defines one merge of a pull request that a command or a tool call makes, with the pull request
 * it targets, or null where that cannot be named.
 */
export interface PullRequestMerge {
  readonly target: GhPullRequestTarget | null;
}

interface PullRequestMergesOptions {
  readonly cwd: string;
}

const restMergesOf = ({ endpoint, method }: GitHubApiRequest): readonly PullRequestMerge[] => {
  if (method !== HttpMethod.Put || !AnyPullRequestMergeEndpoint.test(endpoint)) {
    return [];
  }
  const named = NamedPullRequestSchema.safeParse(PullRequestMergeEndpoint.exec(endpoint)?.groups);
  return [{ target: named.success ? named.data : null }];
};

const graphQlMergesOf = ({ graphQlMutations }: GitHubApiRequest): readonly PullRequestMerge[] =>
  graphQlMutations.flatMap(name => (GraphQlMergeMutations.has(name) ? [{ target: null }] : []));

const apiMergesOf = (request: GitHubApiRequest): readonly PullRequestMerge[] =>
  request.endpoint === GraphQlEndpoint ? graphQlMergesOf(request) : restMergesOf(request);

/**
 * Finds each merge of a pull request that a shell command makes, through `gh pr merge` or a
 * `gh api` request.
 *
 * A REST request counts only as a `PUT`, the one method of GitHub's merge endpoint that merges.
 */
export const pullRequestMergesIn = (
  command: string,
  { cwd }: PullRequestMergesOptions,
): readonly PullRequestMerge[] => [
  ...ghPullRequestInvocationsIn(command, {
    cwd,
    maxDepth: MergeReadDepth,
    subcommands: [GhPullRequestSubcommand.Merge],
  }).flatMap(({ flags, target }) =>
    NonMergingMergeFlags.some(flag => flags.has(flag)) ? [] : [{ target }],
  ),
  ...GitHubApiRequest.allIn(command, { cwd, maxDepth: MergeReadDepth }).flatMap(apiMergesOf),
];

/**
 * Names the pull request a GitHub MCP tool call merges, or returns null where the tool merges
 * nothing or its input names no pull request.
 */
export const pullRequestMergedByGitHubTool = (call: GitHubToolCall): null | NumberedPullRequest =>
  call.toolName === GitHubTool.MergePullRequest ? pullRequestWrittenByGitHubTool(call) : null;

import { field, stringField } from '@tooling/lib/claude-hooks';

import { GitHubTool, GitHubToolGroup, GitHubTools } from '../../../config/github-tools.mts';

import { writtenBranchOf } from './branches.mts';

/**
 * Defines one MCP tool call, by the tool's name and the input it was given.
 */
export interface GitHubToolCall {
  readonly toolInput: unknown;
  readonly toolName: string;
}

type GroupOfTool<Tool extends GitHubTool> = (typeof GitHubTools)[Tool]['groups'][number];

type PullRequestWriteTool = {
  [Tool in GitHubTool]: typeof GitHubToolGroup.PullRequestWrite extends GroupOfTool<Tool>
    ? Tool
    : never;
}[GitHubTool];

interface PullRequestWriteReader {
  readonly isGatedWrite: (toolInput: unknown) => boolean;
  readonly numberField: string;
}

interface NamedPullRequestOptions {
  readonly numberField: string;
}

const GitHubToolNames = new Set(Object.values(GitHubTool));

const isGitHubTool = (toolName: string): toolName is GitHubTool =>
  GitHubToolNames.has(toolName as GitHubTool);

/**
 * Reports whether a tool name is one of the GitHub MCP server's tools in the given group.
 */
export const isGitHubToolIn = (toolName: string, group: GitHubToolGroup): boolean =>
  isGitHubTool(toolName) && GitHubTools[toolName].groups.some(toolGroup => toolGroup === group);

/**
 * Resolves the branch a GitHub MCP tool call writes to, or returns null where the tool writes none.
 *
 * GitHub writes a call with an absent or empty `branch` input to the repository's default branch,
 * so such a call resolves to {@link DefaultBranch}.
 */
export const branchWrittenByGitHubTool = ({
  toolInput,
  toolName,
}: GitHubToolCall): null | string =>
  isGitHubToolIn(toolName, GitHubToolGroup.BranchWrite)
    ? writtenBranchOf(stringField(toolInput, 'branch'))
    : null;

/**
 * Defines a pull request named by its number and repository.
 */
export interface NumberedPullRequest {
  readonly number: number;
  readonly owner: string;
  readonly repo: string;
}

const namedPullRequestOf = (
  toolInput: unknown,
  { numberField }: NamedPullRequestOptions,
): null | NumberedPullRequest => {
  const owner = stringField(toolInput, 'owner');
  const repo = stringField(toolInput, 'repo');
  const number = field(toolInput, numberField);
  return owner !== undefined && repo !== undefined && typeof number === 'number'
    ? { number, owner, repo }
    : null;
};

export const pullRequestBranchUpdatedByGitHubTool = ({
  toolInput,
  toolName,
}: GitHubToolCall): null | NumberedPullRequest =>
  isGitHubToolIn(toolName, GitHubToolGroup.PullRequestBranchUpdate)
    ? namedPullRequestOf(toolInput, { numberField: 'pullNumber' })
    : null;

const hasBody = (toolInput: unknown): boolean => (stringField(toolInput, 'body') ?? '') !== '';

const PullRequestWriteReaders: Readonly<Record<PullRequestWriteTool, PullRequestWriteReader>> =
  Object.freeze({
    [GitHubTool.AddIssueComment]: { isGatedWrite: hasBody, numberField: 'issue_number' },
    [GitHubTool.AddReplyToPullRequestComment]: {
      isGatedWrite: hasBody,
      numberField: 'pullNumber',
    },
    [GitHubTool.IssueWrite]: {
      isGatedWrite: toolInput =>
        stringField(toolInput, 'method') === 'update' && Array.isArray(field(toolInput, 'labels')),
      numberField: 'issue_number',
    },
    [GitHubTool.MergePullRequest]: { isGatedWrite: () => true, numberField: 'pullNumber' },
    [GitHubTool.UpdatePullRequest]: {
      isGatedWrite: toolInput => typeof field(toolInput, 'draft') === 'boolean',
      numberField: 'pullNumber',
    },
  });

const isPullRequestWriteTool = (toolName: string): toolName is PullRequestWriteTool =>
  isGitHubToolIn(toolName, GitHubToolGroup.PullRequestWrite);

/**
 * Resolves the pull request a GitHub MCP tool call writes to, or returns null where the call is a
 * comment or reply with no body, an update that sets neither the draft state nor the labels, or no
 * pull request write at all.
 */
export const pullRequestWrittenByGitHubTool = ({
  toolInput,
  toolName,
}: GitHubToolCall): null | NumberedPullRequest => {
  if (!isPullRequestWriteTool(toolName)) {
    return null;
  }
  return PullRequestWriteReaders[toolName].isGatedWrite(toolInput)
    ? namedPullRequestOf(toolInput, { numberField: PullRequestWriteReaders[toolName].numberField })
    : null;
};

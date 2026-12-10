import { basename } from 'node:path';

import { field, stringField } from '@tooling/lib/claude-hooks';
import type { ShellRun } from '@tooling/lib/shell';
import { ShellCommand } from '@tooling/lib/shell';

import { GitHubToolGroup } from '../../../config/github-tools.mts';

import { ApiRepositoryPath, BashTool, HttpMethod } from './constants.mts';
import { GitHubApiRequest } from './request.mts';
import { isGitHubToolIn } from './tools.mts';

/**
 * Defines the two kinds of pull request call the rule reminders tell apart.
 */
export const PullRequestCall = Object.freeze({
  Create: 'create',
  Edit: 'edit',
} as const);

export type PullRequestCall = (typeof PullRequestCall)[keyof typeof PullRequestCall];

interface BashCall {
  readonly command: string;
  readonly cwd: string;
}

const CreatePullRequestMutation = 'createPullRequest';

const UpdatePullRequestMutation = 'updatePullRequest';

const PullsEndpoint = new RegExp(String.raw`${ApiRepositoryPath}pulls\/?$`);

const PullEndpoint = new RegExp(
  String.raw`${ApiRepositoryPath}pulls\/(?:\d+|\{number\}|\$[^/]*)\/?$`,
);

const GhCreateSubcommands = new Set(['create', 'new']);

const GhEditSubcommands = new Set(['edit']);

const GhBodyFlags = new Set(['--body', '--body-file', '-F', '-b']);

const GhBodyFlagAssignment = /^--body(?:-file)?=/;

const runsProgram = (words: readonly string[], program: string): boolean =>
  words.slice(0, 1).some(word => basename(word) === program);

export const isGhPullRequestCommand = (
  words: readonly string[],
  subcommands: ReadonlySet<string>,
): boolean =>
  runsProgram(words, 'gh') && words.at(1) === 'pr' && subcommands.has(words.at(2) ?? '');

const isHubPullRequest = (words: readonly string[]): boolean =>
  runsProgram(words, 'hub') && words.at(1) === 'pull-request';

const isGhBodyFlag = (word: string): boolean =>
  GhBodyFlags.has(word) || GhBodyFlagAssignment.test(word);

const isGhPullRequestBodyEdit = (words: readonly string[]): boolean =>
  isGhPullRequestCommand(words, GhEditSubcommands) && words.slice(3).some(isGhBodyFlag);

const isApiCreate = (request: GitHubApiRequest): boolean =>
  (request.isWrite && PullsEndpoint.test(request.endpoint)) ||
  request.graphQlMutations.includes(CreatePullRequestMutation);

const isApiItemEdit = (request: GitHubApiRequest): boolean => {
  if (!request.isWrite) {
    return false;
  }
  if (request.field('body') !== undefined) {
    return true;
  }
  return (
    (request.method === HttpMethod.Patch || request.method === HttpMethod.Put) &&
    !request.bodyIsKnown
  );
};

const isApiMutationEdit = (request: GitHubApiRequest): boolean =>
  request.graphQlMutations.includes(UpdatePullRequestMutation) &&
  (request.graphQlArgument('body') !== null || !request.bodyIsKnown);

const isApiEdit = (request: GitHubApiRequest): boolean =>
  isApiMutationEdit(request) || (PullEndpoint.test(request.endpoint) && isApiItemEdit(request));

const apiCallOf = (request: GitHubApiRequest | null): null | PullRequestCall => {
  if (request === null) {
    return null;
  }
  if (isApiCreate(request)) {
    return PullRequestCall.Create;
  }
  return isApiEdit(request) ? PullRequestCall.Edit : null;
};

const runCallOf = (run: ShellRun, command: string): null | PullRequestCall => {
  if (isGhPullRequestCommand(run.words, GhCreateSubcommands) || isHubPullRequest(run.words)) {
    return PullRequestCall.Create;
  }
  if (isGhPullRequestBodyEdit(run.words)) {
    return PullRequestCall.Edit;
  }
  return apiCallOf(GitHubApiRequest.of(run, { command }));
};

const commandCallOf = ({ command, cwd }: BashCall): null | PullRequestCall => {
  const calls = new Set(
    ShellCommand.parse(command)
      .runs({ cwd })
      .map(run => runCallOf(run, command)),
  );
  if (calls.has(PullRequestCall.Create)) {
    return PullRequestCall.Create;
  }
  return calls.has(PullRequestCall.Edit) ? PullRequestCall.Edit : null;
};

/**
 * Classifies a tool call as one creating a pull request, one editing a pull request's body, or
 * neither, through every route a pull request is written by: the GitHub MCP tools, `gh`, `hub`, a
 * raw REST call and a GraphQL mutation.
 *
 * The MCP update tool counts as an edit only with a non-empty `body`, and a command creating a pull
 * request in any of its runs counts as a create. A `gh` or `hub` call is matched on the words of a
 * run, so a message that mentions one is never read as one.
 */
export const pullRequestCallOf = (payload: unknown): null | PullRequestCall => {
  const toolName = stringField(payload, 'tool_name') ?? '';
  const toolInput = field(payload, 'tool_input');
  if (isGitHubToolIn(toolName, GitHubToolGroup.PullRequestCreate)) {
    return PullRequestCall.Create;
  }
  if (isGitHubToolIn(toolName, GitHubToolGroup.PullRequestUpdate)) {
    return (stringField(toolInput, 'body') ?? '') === '' ? null : PullRequestCall.Edit;
  }
  return toolName === BashTool
    ? commandCallOf({
        command: stringField(toolInput, 'command') ?? '',
        cwd: stringField(payload, 'cwd') ?? process.cwd(),
      })
    : null;
};

import { field, stringField } from '@tooling/lib/claude-hooks';
import { GitHubTool } from '@tooling/monorepo/config/github-tools';
import { GhPullRequestSubcommand } from '@tooling/monorepo/config/pull-requests/gh-invocations';
import { GitHubApiRequest } from '@tooling/monorepo/model/github/tool-calls';

import { HelpFlags } from './constants.mts';
import { ghPullRequestInvocationsIn } from './gh-pull-request-invocations.mts';

/**
 * Defines what {@link marksPullRequestReady} reads a Bash command against, besides the payload.
 */
interface MarksPullRequestReadyOptions {
  readonly cwd: string;
}

const BashToolName = 'Bash';

const MarkReadyMutation = 'markPullRequestReadyForReview';

/**
 * Defines the `gh pr ready` flag under which the command marks no pull request ready.
 *
 * `gh pr ready --undo` converts the pull request back to a draft.
 */
const UndoFlag = '--undo';

const ghMarksReady = (command: string, { cwd }: MarksPullRequestReadyOptions): boolean =>
  ghPullRequestInvocationsIn(command, {
    cwd,
    subcommands: [GhPullRequestSubcommand.Ready],
  }).some(({ flags }) => !flags.has(UndoFlag) && !HelpFlags.some(flag => flags.has(flag)));

const graphQlMarksReady = (command: string, { cwd }: MarksPullRequestReadyOptions): boolean =>
  GitHubApiRequest.allIn(command, { cwd }).some(
    request => request.bodyIsKnown && request.graphQlMutations.includes(MarkReadyMutation),
  );

/**
 * Reports whether a `PreToolUse` payload is a call that marks a pull request ready for review, in
 * one of three forms:
 *
 * 1. **The MCP tool**: an `update_pull_request` call that sets `draft` to exactly `false`.
 * 2. **The GitHub CLI**: a `gh pr ready` command without `--undo` or a help flag.
 * 3. **The GraphQL API**: a `gh api graphql` request whose body can be read and carries the
 *    `markPullRequestReadyForReview` mutation.
 *
 * An `update_pull_request` call with no `draft` key, or with `draft` set to `true`, does not count,
 * because the tool also edits a pull request's title and converts a pull request to a draft.
 */
export const marksPullRequestReady = (
  payload: unknown,
  options: MarksPullRequestReadyOptions,
): boolean => {
  const toolName = stringField(payload, 'tool_name');
  const toolInput = field(payload, 'tool_input');
  if (toolName === GitHubTool.UpdatePullRequest) {
    return field(toolInput, 'draft') === false;
  }
  const command = toolName === BashToolName ? stringField(toolInput, 'command') : undefined;
  return (
    command !== undefined && (ghMarksReady(command, options) || graphQlMarksReady(command, options))
  );
};

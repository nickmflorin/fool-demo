import { GhPullRequestSubcommand } from '@tooling/monorepo/config/pull-requests/gh-invocations';
import {
  ReviewWriteEndpoint,
  ReviewWriteEndpoints,
} from '@tooling/monorepo/config/pull-requests/review-write-classes';
import type { NumberedPullRequest } from '@tooling/monorepo/model/github/tool-calls';
import { GitHubApiRequest, HttpMethod } from '@tooling/monorepo/model/github/tool-calls';

import type { GhPullRequestTarget } from './gh-pull-request-invocations.mts';

import {
  HelpFlags,
  IssueEndpoint,
  IssueLabelsEndpoint,
  PullRequestMergeEndpoint,
} from './constants.mts';
import { ghPullRequestInvocationsIn } from './gh-pull-request-invocations.mts';
import { postFeedbackTargetsIn } from './post-feedback-invocations.mts';
import { NamedPullRequestSchema } from './schemas.mts';

interface PullRequestWritesOptions {
  readonly cwd: string;
}

interface PullRequestApiRoute {
  readonly isGatedWrite: (request: GitHubApiRequest) => boolean;
  readonly pattern: RegExp;
}

const LabelsFieldPath = /^labels(?:\.|$)/;

const GatedInvocations: Readonly<
  Record<GhPullRequestSubcommand, (flags: ReadonlySet<string>) => boolean>
> = Object.freeze({
  [GhPullRequestSubcommand.Comment]: () => true,
  [GhPullRequestSubcommand.Edit]: flags => flags.has('--add-label') || flags.has('--remove-label'),
  [GhPullRequestSubcommand.Merge]: () => true,
  [GhPullRequestSubcommand.Ready]: () => true,
  [GhPullRequestSubcommand.UpdateBranch]: () => false,
});

const isPost = ({ method }: GitHubApiRequest): boolean => method === HttpMethod.Post;

const PullRequestApiRoutes: readonly PullRequestApiRoute[] = [
  { isGatedWrite: isPost, pattern: ReviewWriteEndpoints[ReviewWriteEndpoint.IssueComment].pattern },
  {
    isGatedWrite: isPost,
    pattern: ReviewWriteEndpoints[ReviewWriteEndpoint.PullCommentReply].pattern,
  },
  {
    isGatedWrite: request => isPost(request) && request.field('in_reply_to') !== undefined,
    pattern: ReviewWriteEndpoints[ReviewWriteEndpoint.PullComment].pattern,
  },
  {
    isGatedWrite: ({ method }) => method === HttpMethod.Put,
    pattern: PullRequestMergeEndpoint,
  },
  { isGatedWrite: ({ isWrite }) => isWrite, pattern: IssueLabelsEndpoint },
  {
    isGatedWrite: ({ fields, method }) =>
      method === HttpMethod.Patch && [...fields.keys()].some(path => LabelsFieldPath.test(path)),
    pattern: IssueEndpoint,
  },
];

const apiTargetsOf = (request: GitHubApiRequest): readonly NumberedPullRequest[] =>
  PullRequestApiRoutes.flatMap(({ isGatedWrite, pattern }) => {
    const named = NamedPullRequestSchema.safeParse(pattern.exec(request.endpoint)?.groups);
    return named.success && isGatedWrite(request) ? [named.data] : [];
  });

/**
 * Reads the pull requests a shell command writes to through `gh pr`, the GitHub API or the
 * `pr-feedback` script, one target per write: a comment, a reply, a label change, a merge or
 * marking a draft ready.
 */
export const pullRequestWritesIn = (
  command: string,
  { cwd }: PullRequestWritesOptions,
): readonly GhPullRequestTarget[] => [
  ...ghPullRequestInvocationsIn(command, {
    cwd,
    subcommands: Object.values(GhPullRequestSubcommand),
  }).flatMap(({ flags, subcommand, target }) =>
    target !== null &&
    !HelpFlags.some(flag => flags.has(flag)) &&
    GatedInvocations[subcommand](flags)
      ? [target]
      : [],
  ),
  ...GitHubApiRequest.allIn(command, { cwd }).flatMap(apiTargetsOf),
  ...postFeedbackTargetsIn(command, { cwd }),
];

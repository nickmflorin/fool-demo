import {
  PostFeedbackRoute,
  PostFeedbackValueFlag,
} from '@tooling/monorepo/config/pull-requests/post-feedback-route';
import { ApiRepositoryPath } from '@tooling/monorepo/model/github/tool-calls';

/**
 * Defines the start of a repository endpoint's path that names its repository outright, as the
 * pattern source each endpoint pattern appends its own suffix to, capturing the owner and the
 * repository.
 *
 * A shell variable left unresolved names no repository, so a segment holding `$` is refused rather
 * than looked up, where it could resolve to the wrong one. The `{owner}` and `{repo}` placeholders
 * pass, because `gh api` fills them in from the working directory's repository.
 */
const NamedRepositoryPath = String.raw`^repos\/(?<owner>[^/$]+)\/(?<repo>[^/$]+)\/`;

/**
 * Defines the REST endpoint that merges a pull request, capturing its repository and number.
 *
 * A REST merge names the pull request only in its path, so the path is what identifies it.
 */
export const PullRequestMergeEndpoint = new RegExp(
  String.raw`${NamedRepositoryPath}pulls\/(?<number>\d+)\/merge\/?$`,
);

/**
 * Defines the REST endpoint that merges a pull request, matched whatever its repository and number
 * segments hold, a shell variable included.
 */
export const AnyPullRequestMergeEndpoint = new RegExp(
  String.raw`${ApiRepositoryPath}pulls\/.+\/merge\/?$`,
);

/**
 * Defines the GraphQL mutations that merge a pull request.
 *
 * `enablePullRequestAutoMerge` is among them because GitHub merges the pull request once its
 * requirements are met. Both mutations name the pull request by its node id alone, which carries
 * neither its number nor its repository.
 */
export const GraphQlMergeMutations = new Set(['enablePullRequestAutoMerge', 'mergePullRequest']);

/**
 * Defines the REST endpoints of an issue's labels, capturing its repository and number.
 *
 * GitHub labels a pull request through its issue routes, because pull requests and issues share
 * one number sequence.
 */
export const IssueLabelsEndpoint = new RegExp(
  String.raw`${NamedRepositoryPath}issues\/(?<number>\d+)\/labels(?:\/[^/]+)?\/?$`,
);

/**
 * Defines the REST endpoint of one issue, capturing its repository and number.
 *
 * GitHub edits a pull request's labels through its issue routes, because pull requests and issues
 * share one number sequence.
 */
export const IssueEndpoint = new RegExp(
  String.raw`${NamedRepositoryPath}issues\/(?<number>\d+)\/?$`,
);

/**
 * Defines the placeholders that stand for the working directory's repository where a command names
 * none.
 *
 * `gh api` fills these placeholders in from the working directory's repository.
 */
export const CheckoutRepositorySegments = Object.freeze({
  owner: '{owner}',
  repo: '{repo}',
} as const);

/**
 * Defines the flags that ask a command for its help rather than running it.
 */
export const HelpFlags = ['--help', '-h'];

/**
 * Defines the flags with which `gh pr merge` merges nothing.
 *
 * `--auto` is not among them, because GitHub merges the pull request once its checks pass.
 */
export const NonMergingMergeFlags = [...HelpFlags, '--disable-auto'];

/**
 * Defines how deep a read of the merges in a shell command follows wrappers and command
 * substitutions.
 */
export const MergeReadDepth = 32;

/**
 * Defines the values that switch a boolean `gh` flag off, as in `--help=false`.
 */
export const FalseFlagValues = new Set(['0', 'F', 'FALSE', 'False', 'f', 'false']);

/**
 * Defines the words after `yarn` that run the `pr-feedback` script or the `repair-duplicates`
 * script.
 *
 * Yarn runs a workspace's script whether or not `run` comes before its name.
 */
export const PostFeedbackRoutePrefixes: readonly (readonly string[])[] = [
  ['workspace', PostFeedbackRoute.workspace, PostFeedbackRoute.script],
  ['workspace', PostFeedbackRoute.workspace, 'run', PostFeedbackRoute.script],
  ['workspace', PostFeedbackRoute.workspace, 'repair-duplicates'],
  ['workspace', PostFeedbackRoute.workspace, 'run', 'repair-duplicates'],
];

/**
 * Defines the flags of the `pr-feedback` script that take a value, each mapped to its own name.
 */
export const PostFeedbackValueFlagNames: ReadonlyMap<string, string> = new Map(
  Object.values(PostFeedbackValueFlag).map(flag => [flag, flag]),
);

/**
 * Defines an `owner/name` value of the `pr-feedback` script's repository flag, capturing the owner
 * and the repository.
 *
 * The pattern admits no `$`, because an unresolved shell variable such as `$REPO` names no
 * repository.
 */
export const PostFeedbackRepositoryValue = /^(?<owner>[\w.-]+)\/(?<repo>[\w.-]+)$/;

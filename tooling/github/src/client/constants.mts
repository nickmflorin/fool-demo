import type { ReviewCommentSubject } from '@tooling/monorepo/model';
import { FeedbackPlacement } from '@tooling/monorepo/model';
import { GitHubPullRequestState } from '@tooling/monorepo/model/github/client';
import { PullRequestMergeState } from '@tooling/monorepo/model/pr-workflow';

/**
 * Defines the prefix that names a remote-tracking branch of origin.
 */
export const OriginPrefix = 'origin/';

/**
 * Defines the ref namespace that holds origin's integration branches.
 */
export const IntegrationRefs = 'refs/remotes/origin/integration/';

/**
 * Defines the index stage numbers git gives the three versions of a conflicted path.
 */
export const ConflictStage = Object.freeze({
  Ancestor: '1',
  Base: '2',
  Replayed: '3',
} as const);

export type ConflictStage = (typeof ConflictStage)[keyof typeof ConflictStage];

/**
 * Defines the files, under a worktree's git directory, that name the branch a rebase in progress is
 * replaying.
 *
 * A worktree in the middle of a rebase has a detached HEAD, so `git worktree list` names no branch
 * for it, and git keeps the branch in the `head-name` file of the rebase backend that is running.
 */
export const RebaseHeadFiles = Object.freeze(['rebase-merge/head-name', 'rebase-apply/head-name']);

/**
 * Defines the prefix of a branch's full ref name.
 *
 * Git writes `detached HEAD` to a rebase's `head-name` file when the rebase started from a detached
 * HEAD, so a `head-name` value without this prefix names no branch.
 */
export const BranchRefPrefix = 'refs/heads/';

/**
 * Defines the directory, under a repository's git directory, where git records conflict
 * resolutions to reuse.
 */
export const RerereCache = 'rr-cache';

/**
 * Defines the character that separates the fields of a commit a plan reads.
 */
export const PlanCommitFieldSeparator = '\u001F';

/**
 * Defines the `git log` format a plan reads a commit through, its fields separated by
 * {@link PlanCommitFieldSeparator}.
 */
export const PlanCommitFormat = '--format=%H%x1f%cs%x1f%s%x1f%b';

/**
 * Defines the exit status `git merge-tree` reports for a merge that conflicts.
 */
export const MergeTreeConflictStatus = 1;

/**
 * Defines the most `HEAD` reflog entries read to find when `HEAD` first held a commit.
 */
export const ReflogScanLimit = 500;

/**
 * Defines a line of the reflog printed as `%H %gd` under `--date=unix`, capturing the commit and
 * the seconds of the entry.
 *
 * Under `--date=unix`, git prints `%gd` as `HEAD@{<unix seconds>}` rather than as an entry's index.
 */
export const ReflogEntry = /^(?<commit>[0-9a-f]+) \S+@\{(?<seconds>\d+)\}$/u;

/**
 * Defines the shape of a git object id, SHA-1 or SHA-256.
 *
 * `git merge-tree` exits 1 both for a conflicted merge and for a ref it cannot resolve, and only a
 * conflicted merge prints the merged tree's id first.
 */
export const ObjectId = /^(?:[\da-f]{40}|[\da-f]{64})$/;

/**
 * Defines an entry of `git ls-files -u`, capturing its blob id and its stage.
 */
export const UnmergedEntry = /^\d{6} ([0-9a-f]+) ([123])\t/g;

/**
 * Defines the output of `git rev-list --left-right --count`, capturing the commits only the left
 * side holds and the commits only the right side holds.
 */
export const LeftRightCount = /^(\d+)\s+(\d+)$/u;

/**
 * Defines the width of the status and the space that open an entry of `git status --porcelain`.
 */
export const PorcelainStatusWidth = 3;

/**
 * Defines the status of a `git status --porcelain` entry for a rename or a copy.
 *
 * Under `-z`, git follows such an entry with its original path as a separate entry that carries no
 * status of its own.
 */
export const PorcelainTwoPathStatus = /^(?:[CR]|.[CR])/u;

/**
 * Defines the end of the error line `gh` prints for a refused request, capturing the HTTP status.
 *
 * `gh` exits 1 for every HTTP error, so the `gh: <message> (HTTP NNN)` line on its standard error
 * is the only sign that GitHub refused the write and did not carry it out.
 */
export const GhHttpStatusSuffix = /\(HTTP (\d{3})\)\s*$/;

/**
 * Defines the prefix that starts the error line `gh` prints for a refused request.
 */
export const GhErrorPrefix = /^gh: /;

/**
 * Defines the most characters a refused request's reason may take, its ellipsis included.
 */
export const RefusedReasonMaxLength = 400;

/**
 * Defines the text that joins the parts of a refused request's reason.
 */
export const RefusedReasonSeparator = '; ';

/**
 * Defines the text that ends a refused request's reason cut to its longest length.
 */
export const RefusedReasonEllipsis = '...';

/**
 * Defines the state GitHub gives a review comment its author has not yet submitted.
 *
 * GitHub includes the viewer's own pending comments among a thread's comments.
 */
export const PendingCommentState = 'PENDING';

/**
 * Defines the login this client reports for an author GitHub returns as null.
 *
 * GitHub returns a null author for a comment whose account was deleted.
 */
export const GhostLogin = 'ghost';

/**
 * Defines, for each {@link GitHubPullRequestState}, the REST `state` filter and the `jq` filter a
 * read of a pull request's number in that state takes.
 *
 * GitHub's REST list of pull requests filters only by `open`, `closed` or `all`, and reports a
 * merged pull request as `closed` with a non-null `merged_at`, so a closed pull request and a
 * merged one are told apart in `jq`.
 */
export const PullRequestNumberReads = Object.freeze({
  [GitHubPullRequestState.Closed]: {
    jq: 'map(select(.merged_at == null)) | .[0].number',
    restState: 'closed',
  },
  [GitHubPullRequestState.Merged]: {
    jq: 'map(select(.merged_at != null)) | .[0].number',
    restState: 'closed',
  },
  [GitHubPullRequestState.Open]: { jq: '.[0].number', restState: 'open' },
} as const satisfies Record<
  GitHubPullRequestState,
  { readonly jq: string; readonly restState: 'closed' | 'open' }
>);

/**
 * Resolves the filters {@link PullRequestNumberReads} holds for a pull request state.
 */
export type PullRequestNumberRead<T extends GitHubPullRequestState = GitHubPullRequestState> =
  (typeof PullRequestNumberReads)[T];

/**
 * Resolves the `jq` filter that picks out the number of a pull request in a given state.
 */
export type PullRequestNumberReadJq<T extends GitHubPullRequestState = GitHubPullRequestState> =
  (typeof PullRequestNumberReads)[T]['jq'];

/**
 * Resolves the REST `state` filter sent to list the pull requests in a given state.
 */
export type PullRequestNumberReadRestState<
  T extends GitHubPullRequestState = GitHubPullRequestState,
> = (typeof PullRequestNumberReads)[T]['restState'];

/**
 * Looks up the `jq` filter that picks out the number of a pull request in a given state.
 */
export const getPullRequestNumberReadJq = <T extends GitHubPullRequestState>(
  state: T,
): PullRequestNumberReadJq<T> => PullRequestNumberReads[state].jq;

/**
 * Looks up the REST `state` filter sent to list the pull requests in a given state.
 */
export const getPullRequestNumberReadRestState = <T extends GitHubPullRequestState>(
  state: T,
): PullRequestNumberReadRestState<T> => PullRequestNumberReads[state].restState;

/**
 * Defines the HTTP statuses of a refused write that GitHub may have refused under its rate limit.
 *
 * GitHub's secondary rate limit refuses content creation with one of these statuses.
 */
export const RateLimitHttpStatuses: ReadonlySet<number> = new Set([403, 429]);

/**
 * Defines the text that marks a refusal's reason as one GitHub gave under a rate limit.
 *
 * GitHub can refuse a GraphQL write under its rate limit with status 200, and `gh` then may print
 * no `(HTTP NNN)` suffix, so the status alone does not mark the refusal.
 */
export const RateLimitReason = /rate limit/i;

/**
 * Defines the HTTP statuses of a response whose body is read for a refusal under a rate limit.
 *
 * GitHub's documentation answers a GraphQL request over its secondary rate limit with status 200 or
 * 403. A 5xx status is left out, because it can arrive after GitHub created the comment.
 */
export const BodyRateLimitHttpStatuses: ReadonlySet<number> = new Set([
  200,
  ...RateLimitHttpStatuses,
]);

/**
 * Defines the response header in which GitHub states the wait it requires before the next write.
 */
export const RetryAfterHeader = 'retry-after';

/**
 * Defines the response header in which GitHub states how many requests its rate limit has left.
 *
 * GitHub asks for a wait until the rate limit resets only where the count it states is 0.
 */
export const RateLimitRemainingHeader = 'x-ratelimit-remaining';

/**
 * Defines the response header in which GitHub states when its rate limit resets, in UTC epoch
 * seconds.
 */
export const RateLimitResetHeader = 'x-ratelimit-reset';

/**
 * Defines the text of a whole number of seconds a GitHub header states.
 *
 * GitHub states a rate limit's reset in epoch seconds, and ten digits hold every such time through
 * the year 2286.
 */
export const WholeNumberText = /^\d{1,10}$/;

/**
 * Defines the output of `gh api --include`, capturing the status line with the headers, and the
 * body.
 *
 * With `--include`, `gh api` prints the status line and the headers before the body, on a success
 * and on a failure alike.
 */
export const IncludedResponseParts = /^(HTTP\/[\s\S]*?)\r?\n\r?\n([\s\S]*)$/;

/**
 * Defines the line break between the header lines `gh api --include` prints.
 */
export const HeaderLineBreak = /\r?\n/;

/**
 * Defines the status line that opens the output of `gh api --include`, capturing the HTTP status.
 *
 * With `--include`, `gh api` prints the status line on a failure as well as on a success.
 */
export const IncludedStatusLine = /^HTTP\/\S+ (\d{3})\b/;

/**
 * Defines the GraphQL mutation that adds a thread, on a line or on a whole file, to a pending
 * review.
 *
 * The comments of GitHub's create-review call take no subject type, so a thread on a whole file can
 * only be added to a pending review through this mutation, with the `FILE` subject type.
 */
export const AddReviewThreadMutation = [
  'mutation($reviewId: ID!, $path: String!, $line: Int, $side: DiffSide, $body: String!,',
  '$subjectType: PullRequestReviewThreadSubjectType!) {',
  'addPullRequestReviewThread(input: { pullRequestReviewId: $reviewId, path: $path,',
  'line: $line, side: $side, body: $body, subjectType: $subjectType }) { thread { id } } }',
].join(' ');

/**
 * Defines the subject type {@link AddReviewThreadMutation} sends for each place a review comment
 * can sit.
 *
 * The values are spelled as GitHub's `PullRequestReviewThreadSubjectType` enum spells them.
 */
export const ReviewThreadSubjectTypes = {
  [FeedbackPlacement.File]: 'FILE',
  [FeedbackPlacement.Line]: 'LINE',
} as const satisfies Record<ReviewCommentSubject, string>;

/**
 * Defines the qualifiers that hold a search to the repository's issues, its pull requests left out.
 *
 * `gh` fills the `{owner}` and `{repo}` placeholders in a `-F` field value from the repository it
 * runs in.
 */
export const PlanIssueSearchScope = 'repo:{owner}/{repo} is:issue';

/**
 * Defines the letters that open each entry of git's `--name-status` output.
 *
 * Git reports `C` for a copy where a user's `diff.renames` setting is `copies`, and `T` for a file
 * whose type changed.
 */
export const NameStatusLetter = Object.freeze({
  Added: 'A',
  Copied: 'C',
  Deleted: 'D',
  Modified: 'M',
  Renamed: 'R',
  TypeChanged: 'T',
} as const);

export type NameStatusLetter = (typeof NameStatusLetter)[keyof typeof NameStatusLetter];

/**
 * Defines the status git's `--name-status` output gives a rename whose content is identical.
 */
export const PureRenameStatus = 'R100';

/**
 * Defines the `.gitattributes` attribute GitHub reads to collapse a generated file in a diff.
 */
export const LinguistGeneratedAttribute = 'linguist-generated';

/**
 * Defines each value `git check-attr` prints for an attribute that marks a file.
 */
export const SetGitAttributeValue = Object.freeze({ Set: 'set', True: 'true' } as const);

/**
 * Defines one value `git check-attr` prints for an attribute that marks a file.
 */
export type SetGitAttributeValue = (typeof SetGitAttributeValue)[keyof typeof SetGitAttributeValue];

/**
 * Defines the values `git check-attr` prints for an attribute that marks a file.
 *
 * Git prints `set` for an attribute written bare and `true` for one written `=true`, while `unset`,
 * `false` and `unspecified` leave the file unmarked.
 */
export const SetGitAttributeValues: ReadonlySet<SetGitAttributeValue> = new Set(
  Object.values(SetGitAttributeValue),
);

/**
 * Defines the carriage return left at the end of a line split from a file with CRLF line endings.
 */
export const TrailingCarriageReturn = /\r$/u;

/**
 * Defines one record of `git grep -z -n` output, capturing the path, the line number and the text.
 *
 * Under `-z`, git ends the path and the line number with a NUL and leaves the path unquoted, so a
 * path may itself hold a newline.
 */
export const GrepRecord = /([^\0]+)\0(\d+)\0([^\n]*)\n?/g;

/**
 * Defines the exit status `git merge-base --is-ancestor` reports where the first commit is not an
 * ancestor of the second.
 *
 * Git exits with another status for a real failure, so only this one means the answer is no.
 */
export const NotAncestorStatus = 1;

/**
 * Defines the message shared by the two commits that stand in for the versions of a change an
 * interdiff compares.
 */
export const ChangeCommitMessage = 'change';

/**
 * Defines the message of the commit the check runner records the index under.
 */
export const ScratchCommitMessage = 'check-runner: the index under check';

/**
 * Defines the author and committer a scratch commit is recorded under.
 *
 * The command `git commit-tree` fails where no `user.email` is configured, so the identity is
 * passed with the command rather than read from the user's configuration.
 */
export const ScratchCommitIdentity = Object.freeze({
  email: 'check-runner@localhost',
  name: 'check-runner',
} as const);

/**
 * Defines the git environment variables a command runs with unset, so that it finds its repository
 * from its working directory.
 */
export const HookRepositoryEnv = Object.freeze({
  GIT_DIR: undefined,
  GIT_INDEX_FILE: undefined,
  GIT_WORK_TREE: undefined,
});

/**
 * Defines the `git ls-files` arguments that list the untracked entries git ignores, an ignored
 * directory as one entry.
 */
export const IgnoredEntryArgs = Object.freeze([
  'ls-files',
  '-z',
  '--others',
  '--ignored',
  '--exclude-standard',
  '--directory',
] as const);

/**
 * Defines the `--creation-factor` an interdiff passes to `git range-diff`.
 *
 * With this factor and the shared {@link ChangeCommitMessage}, `git range-diff` pairs the two
 * versions of a change even where the patch changed a lot.
 */
export const RangeDiffCreationFactor = 100;

/**
 * Defines the markers `git range-diff` prints on the line pairing two commits.
 */
export const RangeDiffMarker = Object.freeze({
  /**
   * A pair whose patches differ.
   */
  Changed: '!',
  /**
   * A pair whose patches are identical.
   */
  Unchanged: '=',
} as const);

/**
 * Defines the line of `git range-diff` output that pairs two commits, capturing its marker.
 */
export const RangeDiffPairLine = /^\s*(?:\d+|-+):\s+(?:[\da-f]+|-+)\s+(?<marker>[!<=>])\s/u;

/**
 * Defines an outer `@@` hunk header of `git range-diff` output, capturing the section it names.
 */
export const RangeDiffHunkHeader = /^ {4}@@ (?<header>.+)$/u;

/**
 * Defines a line of the diff `git range-diff` prints between two patches, capturing its outer
 * marker and the patch line it marks.
 */
export const RangeDiffInnerLine = /^ {4}(?<marker>[ +-])(?<text>.*)$/u;

/**
 * Defines the outer marker of an inner line that both patches share.
 */
export const RangeDiffContextMarker = ' ';

/**
 * Defines the `## path ##` line inside a `git range-diff` hunk that names a file, capturing its
 * header.
 *
 * An outer `@@` header of range-diff output names only the first file of a hunk, and a later file
 * is named only by this line inside that hunk.
 */
export const RangeDiffFileHeader = /^ ?## (?<header>.+) ##$/u;

/**
 * Defines the note `git range-diff` appends to a file header for a new, deleted or mode-changed
 * file.
 */
export const RangeDiffFileStatus = / \((?:new|deleted|mode change)[^)]*\)$/u;

/**
 * Defines the text that separates a hunk header's section from the function context after it.
 */
export const RangeDiffFunctionSeparator = ': ';

/**
 * Defines the text that separates a renamed file's old path from its new one in a file header.
 */
export const RangeDiffRenameSeparator = ' => ';

/**
 * Defines the hunk sections of `git range-diff` output that cover a commit rather than a file.
 */
export const RangeDiffNonFileSections: ReadonlySet<string> = new Set([
  'Commit message',
  'Metadata',
]);

/**
 * Defines the states GitHub gives a pull request's mergeability.
 *
 * The values are spelled as GitHub's GraphQL `MergeableState` enum spells them.
 */
export const GitHubMergeable = Object.freeze({
  Conflicting: 'CONFLICTING',
  Mergeable: 'MERGEABLE',
  Unknown: 'UNKNOWN',
} as const);

export type GitHubMergeable = (typeof GitHubMergeable)[keyof typeof GitHubMergeable];

/**
 * Defines the {@link PullRequestMergeState} each {@link GitHubMergeable} state is reported as.
 */
export const PullRequestMergeStatesByGitHubMergeable = {
  [GitHubMergeable.Conflicting]: PullRequestMergeState.Conflicting,
  [GitHubMergeable.Mergeable]: PullRequestMergeState.Mergeable,
  [GitHubMergeable.Unknown]: PullRequestMergeState.Unknown,
} as const satisfies Record<GitHubMergeable, PullRequestMergeState>;

import type { Result } from '@tooling/lib/errors';
import type {
  ChangeSpan,
  CiRunInput,
  CommitsSinceInput,
  FeedbackPlacement,
  FeedbackThreadInput,
  IOpenPullRequestsClient,
  IRebaseGit,
  PlanPullRequest,
  PullRequestStatusInput,
} from '@tooling/monorepo/model';
import type {
  CreateReviewOptions,
  GitHubPullRequestState,
  GraphqlReadError,
  IReviewGitClient,
  IReviewGitHubClient,
  NewReviewComment,
  PostedCommentError,
  PostedReview,
  PullRequestFeedbackOptions,
  SubmitReviewOptions,
} from '@tooling/monorepo/model/github/client';
import type {
  WriteCooldownRefusal,
  WriteCooldownState,
} from '@tooling/monorepo/model/github/write-cooldown';
import type { AfterPushPullRequest } from '@tooling/monorepo/model/pr-workflow';

import type { TrialMergeError } from './errors.mts';
import type { PlanWireStateNames } from './plan-queries.mts';
import type { CommandError } from '../git/index.mts';
import type { z } from 'zod';

/**
 * Defines the runner a {@link GitHubClient} sends GitHub CLI arguments to, which yields the
 * command's output, or `null` where the command fails.
 */
export type RunGh = (args: readonly string[]) => null | string;

/**
 * Defines what a {@link RunGhChecked} runner passes to the GitHub CLI besides the arguments.
 */
export interface RunGhCheckedOptions {
  /**
   * The text written to the GitHub CLI's standard input.
   */
  readonly input?: string;
  /**
   * The milliseconds the command may run before it is stopped.
   */
  readonly timeout?: number;
}

/**
 * Defines the runner a {@link GitHubClient} sends GitHub CLI arguments to where the caller needs
 * the failure, which yields the command's output or the error carrying its exit status and output.
 */
export type RunGhChecked = (
  args: readonly string[],
  options?: RunGhCheckedOptions,
) => Result<string, CommandError>;

/**
 * Defines what {@link GitHubClient.at} builds a client over.
 */
export interface GitHubClientAtOptions {
  /**
   * The record of GitHub's secondary rate limit the client's writes are held back and paced on, or
   * undefined to write without one.
   */
  readonly cooldown?: IWriteCooldown;
  /**
   * The directory the default runner runs `gh` in.
   */
  readonly cwd: string;
  /**
   * The wait between the threads of a paced review that replaces the real one, for a test or
   * a mock.
   */
  readonly pause?: (milliseconds: number) => void;
  /**
   * The runner that replaces the default one, for a test or a mock.
   */
  readonly run?: RunGh;
  /**
   * The runner that replaces the default one where a failure is returned, for a test or a mock.
   */
  readonly runChecked?: RunGhChecked;
  /**
   * The token the default runners hand `gh` as `GH_TOKEN`, so the client acts as that token's
   * account, or undefined to act as the account `gh` is signed in to.
   */
  readonly token?: string;
}

/**
 * Defines the record of GitHub's secondary rate limit that a {@link GitHubClient} holds its writes
 * back and paces them on.
 */
export interface IWriteCooldown {
  /**
   * Records a review posted in full, which resets the count of refusals the pace grows with and
   * keeps any block still in effect.
   */
  recordCompletion(): void;
  /**
   * Records a write GitHub refused under its secondary rate limit, and returns the state that
   * follows.
   *
   * @param {WriteCooldownRefusal} refusal The waits GitHub stated with the refusal.
   */
  recordRefusal(refusal: WriteCooldownRefusal): WriteCooldownState;
  /**
   * Reads the block in effect and the pace.
   */
  state(): WriteCooldownState;
}

/**
 * Defines the parts a {@link GitHubClient} is built from, once {@link GitHubClient.at} has filled
 * in the defaults.
 */
export interface GitHubClientParts {
  readonly cooldown: IWriteCooldown | null;
  readonly pause: (milliseconds: number) => void;
  readonly run: RunGh;
  readonly runChecked: RunGhChecked;
}

/**
 * Describes a response as `gh api --include` prints it, split into its body and its headers, keyed
 * by the lowercased header name.
 */
export interface IncludedResponse {
  readonly body: string;
  readonly headers: ReadonlyMap<string, string>;
}

/**
 * Defines the parts of a refused write's response that tell whether GitHub refused it under its
 * secondary rate limit.
 */
export interface RateLimitOfOptions {
  readonly headers: ReadonlyMap<string, string>;
  readonly httpStatus: number;
  readonly reason: string;
}

/**
 * Describes one page of a GraphQL connection: its nodes and where the next page starts.
 *
 * @template Node The type of each node the page holds.
 */
export interface GraphqlPage<Node> {
  readonly nodes: readonly Node[];
  readonly pageInfo: {
    readonly endCursor: null | string;
    readonly hasNextPage: boolean;
  };
}

/**
 * Defines an issue's or a pull request's state, as GitHub's GraphQL API names it.
 */
export type PlanWireState = (typeof PlanWireStateNames)[number];

/**
 * Defines an open pull request, as a page of the repository's open pull requests gives it.
 */
export interface PlanPullRequestNode {
  /**
   * Whether the page may leave some of the files the pull request changes unlisted.
   *
   * GitHub returns at most 100 nodes of a connection per request.
   */
  readonly hasMorePaths: boolean;
  readonly pullRequest: PlanPullRequest;
}

/**
 * Defines one page of the paths a pull request changes, with whether the pull request merged.
 */
export interface PlanPullRequestChangesPage {
  readonly files: GraphqlPage<string>;
  readonly isMerged: boolean;
}

/**
 * Describes a line comment as the REST create-review call takes it, without the subject this
 * tooling gives it.
 */
export type LineCommentPayload = Omit<
  Extract<NewReviewComment, { readonly subject: typeof FeedbackPlacement.Line }>,
  'subject'
>;

/**
 * Resolves the type of a zod schema that parses input of any type into a given output.
 */
export type SchemaOf<Output> = z.ZodType<Output, z.ZodTypeDef, unknown>;

/**
 * Defines the review one of the {@link PacedReviewSteps} reads or deletes.
 */
export interface ReviewLookupOptions {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
  readonly reviewId: number;
}

/**
 * Defines the pending review a thread is added to, and the comment that opens the thread.
 */
export interface NewReviewThreadOptions {
  readonly comment: NewReviewComment;
  /**
   * The GraphQL node id of the pending review, rather than its REST id.
   */
  readonly reviewNodeId: string;
}

/**
 * Defines the GitHub writes and reads a {@link PacedReviewWriter} posts a review through.
 */
export interface PacedReviewSteps {
  readonly addThread: (options: NewReviewThreadOptions) => Result<string, PostedCommentError>;
  readonly createAtOnce: (options: CreateReviewOptions) => Result<PostedReview, PostedCommentError>;
  readonly deletePending: (options: ReviewLookupOptions) => Result<null, PostedCommentError>;
  readonly readReview: (options: ReviewLookupOptions) => Result<PostedReview, GraphqlReadError>;
  readonly submit: (options: SubmitReviewOptions) => Result<PostedReview, PostedCommentError>;
}

/**
 * Defines what {@link PacedReviewWriter.of} builds a writer over.
 */
export interface PacedReviewWriterOptions {
  /**
   * The record of GitHub's secondary rate limit the writer paces on, or null to pace at the base
   * interval.
   */
  readonly cooldown: IWriteCooldown | null;
  /**
   * The wait the writer takes before each thread after the first.
   */
  readonly pause: (milliseconds: number) => void;
  readonly steps: PacedReviewSteps;
}

/**
 * Defines the two commits whose span {@link IGitHubClient.getCommitsSince} reads.
 */
export interface CommitsSinceOptions {
  readonly base: string;
  readonly head: string;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the pull request whose status {@link IGitHubClient.getPullRequestStatus} reads.
 */
export interface PullRequestStatusOptions {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the branch or the commit whose CI runs {@link IGitHubClient.getCiRuns} reads.
 */
export type CiRunsOptions = { readonly branch: string } | { readonly commit: string };

/**
 * Defines the branch whose pull request {@link IGitHubClient.getBranchPullRequest} looks up.
 */
export interface BranchPullRequestOptions {
  readonly branch: string;
  /**
   * The URL of the remote the branch is pushed to, which names the repository whose pull request is
   * read. Where the URL names no GitHub repository, `gh` reads the checkout's default one.
   */
  readonly remoteUrl?: string | undefined;
}

/**
 * Defines the pull request whose head branch {@link IGitHubClient.getPullRequestHeadBranch} reads.
 */
export interface PullRequestHeadBranchOptions {
  readonly number: number;
  readonly owner: string;
  readonly repo: string;
}

/**
 * Defines the pull request {@link IGitHubClient.getPullRequestNumber} looks up.
 */
export interface PullRequestNumberOptions {
  readonly branch: string;
  /**
   * The owner of the fork the branch lives in, where it differs from the repository's owner.
   */
  readonly headOwner?: string;
  readonly owner: string;
  readonly repo: string;
  readonly state: GitHubPullRequestState;
}

/**
 * Defines the pull requests a REST read selects in a repository, and the `jq` filter its output is
 * printed through.
 */
export type ReadPullRequestsOptions = (
  | {
      /**
       * The bare name of the branch whose pull requests are read, without its owner.
       */
      readonly branch: string;
      /**
       * The owner of the fork the branch lives in, where it differs from the repository's owner.
       */
      readonly headOwner?: string;
      readonly number?: never;
      readonly state: GitHubPullRequestState;
    }
  | {
      readonly branch?: never;
      readonly headOwner?: never;
      /**
       * The number of the one pull request to read.
       */
      readonly number: number;
      readonly state?: never;
    }
) & {
  readonly jq: string;
  readonly owner: string;
  readonly repo: string;
};

/**
 * Defines the runner a {@link GitClient} sends git arguments to, which yields the command's output,
 * or `null` where the command fails.
 */
export type RunGit = (args: readonly string[]) => null | string;

/**
 * Defines the runner a {@link GitClient} sends git arguments to where the caller needs the
 * failure, which yields the command's output or the error carrying its exit status and output.
 */
export type RunGitChecked = (
  args: readonly string[],
  options?: RunGitCheckedOptions,
) => Result<string, CommandError>;

/**
 * Defines what a {@link RunGitChecked} runner passes to git besides the arguments.
 */
export interface RunGitCheckedOptions {
  readonly env?: Readonly<Partial<Record<string, string>>>;
}

/**
 * Defines what a {@link RunGitBytes} runner passes to git besides the arguments.
 */
export interface RunGitBytesOptions {
  /**
   * The bytes written to git's standard input, which `git patch-id` reads its diff from.
   */
  readonly input?: Buffer;
}

/**
 * Defines the runner a {@link GitClient} sends git arguments to where the output is read as bytes,
 * which yields the output or the error git failed with.
 */
export type RunGitBytes = (
  args: readonly string[],
  options?: RunGitBytesOptions,
) => Result<Buffer, CommandError>;

/**
 * Defines what {@link GitClient.at} builds a client over.
 */
export interface GitClientAtOptions {
  /**
   * The directory the default runners run `git` in.
   */
  readonly cwd: string;
  /**
   * The runner that replaces the default one, for a test or a mock.
   */
  readonly run?: RunGit;
  /**
   * The runner that replaces the default one where the output is read as bytes, for a test or a
   * mock.
   */
  readonly runBytes?: RunGitBytes;
  /**
   * The runner that replaces the default one where a failure is returned, for a test or a mock.
   */
  readonly runChecked?: RunGitChecked;
}

/**
 * Defines the two branches whose commits {@link IGitClient.getCommitsBehind} compares.
 */
export interface CommitsBehindOptions {
  /**
   * The branch whose commits the head branch is counted against.
   */
  readonly base: string;
  /**
   * The branch counted as behind.
   */
  readonly head: string;
}

/**
 * Defines the two revisions a trial merge combines, and the commit it may take as their merge base.
 */
export interface TrialMergeOptions {
  readonly base: string;
  readonly head: string;
  /**
   * The commit taken as the merge base in place of the one git computes, so that only the changes
   * between it and the head are merged onto the base, or undefined to let git compute it.
   */
  readonly mergeBase?: string | undefined;
}

/**
 * Defines the outcome of a trial merge: whether it was clean and which paths conflicted.
 */
export interface TrialMerge {
  readonly clean: boolean;
  readonly paths: readonly string[];
}

/**
 * Defines a file the working tree changes against `HEAD`, with the path it had there where git
 * reports it renamed or copied.
 */
export type WorkingTreeChange =
  | { readonly path: string; readonly previousPath: string }
  | { readonly path: string; readonly previousPath?: never };

/**
 * Defines the git operations the tooling runs in a checkout, the branch each worktree holds
 * included, beyond the {@link IRebaseGit} and {@link IReviewGitClient} operations it extends.
 */
export interface IGitClient extends IRebaseGit<CommandError>, IReviewGitClient<CommandError> {
  /**
   * Fetches from origin and drops the remote-tracking refs of branches origin no longer has.
   *
   * @returns {boolean} `true` where the fetch ran, and `false` where git failed.
   */
  fetchOrigin(): boolean;
  fetchOriginRefs(refspecs: readonly string[]): Result<null, CommandError>;
  /**
   * Reads the ISO instant since which HEAD has held the newest commit it shares with `base`,
   * however a merge or a rebase brought it in, or undefined where the newest reflog entry does not
   * hold it.
   *
   * A merge GitHub makes through "Update branch" and that is pulled later carries a commit time
   * older than local runs made against the tree before it, so the time is read from the reflog
   * rather than from a commit.
   */
  getBaseUpdateTime(base: string): Result<string | undefined, CommandError>;
  /**
   * Maps the path of every worktree to the branch it holds, or to null where it holds none or its
   * directory is gone.
   *
   * A worktree mid-rebase maps to the branch it is rebasing: git detaches its HEAD for the rebase,
   * yet the branch stays checked out there. A worktree with no branch stays in the map, because
   * Claude Code places its worktrees inside the primary checkout, under `.claude/worktrees/`, and a
   * path inside one left out would be placed on the primary checkout's branch.
   */
  getBehindCount(options: ChangeSpan): Result<number, CommandError>;
  getBranchByWorktree(): ReadonlyMap<string, null | string>;
  /**
   * Counts the commits on origin's copy of the base branch that origin's copy of the head branch
   * lacks.
   *
   * @param {CommitsBehindOptions} options The base and the head branch, named without `origin/`.
   *
   * @returns {null | number} The count, or `null` where git cannot resolve a branch or cannot run.
   */
  getCommitsBehind(options: CommitsBehindOptions): null | number;
  getGitPath(name: string): Result<string, CommandError>;
  /**
   * Lists the branches under `integration/` on origin, named without the `origin/` prefix.
   */
  getIntegrationBranches(): readonly string[];
  /**
   * Reads which repository the `origin` remote of a directory's checkout names, the directory taken
   * relative to this checkout.
   *
   * @returns {null | string}
   *   The `owner/name` of a GitHub remote in lower case, so that its SSH and HTTPS forms read
   *   alike, the URL itself for any other remote, or null where git cannot read one.
   */
  getOriginRepositoryAt(directory: string): null | string;
  /**
   * Reads the URL of the `origin` remote, or returns null where git fails.
   */
  getOriginUrl(): null | string;
  /**
   * Maps the branch each worktree has checked out to the worktree's path, leaving out a detached
   * worktree.
   */
  getWorktreesByBranch(): ReadonlyMap<string, string>;
  /**
   * Lists the paths git reports as unmerged in the checkout.
   *
   * @returns {Result<readonly string[], CommandError>}
   *   The paths, or the failure where git cannot list them.
   */
  readConflictedPaths(): Result<readonly string[], CommandError>;
  trialMerge(options: TrialMergeOptions): Result<TrialMerge, TrialMergeError>;
}

/**
 * Defines the GitHub reads and writes the pull request tooling makes.
 */
export interface IGitHubClient extends IOpenPullRequestsClient, IReviewGitHubClient {
  /**
   * Looks up the pull request whose head is a branch, or returns null where the branch has none,
   * the name is not a branch name, or `gh` fails or gives an answer that does not parse.
   *
   * GitHub matches a branch's closed or merged pull request as well as its open one, so the pull
   * request found may not be open. GitHub computes mergeability in the background, so a pull
   * request whose mergeability it has not yet computed reads as unknown.
   */
  getBranchPullRequest(options: BranchPullRequestOptions): AfterPushPullRequest | null;
  /**
   * Reads the CI runs of a branch or of a commit.
   */
  getCiRuns(options: CiRunsOptions): Result<readonly CiRunInput[], GraphqlReadError>;
  /**
   * Reads the commits between two commits of a repository.
   */
  getCommitsSince(options: CommitsSinceOptions): Result<CommitsSinceInput, GraphqlReadError>;
  /**
   * Reads the name of a pull request's head branch, or returns null where the read fails.
   */
  getPullRequestHeadBranch(options: PullRequestHeadBranchOptions): null | string;
  /**
   * Looks up the number of the pull request in the given state whose head is the branch, in the
   * repository or in the fork `headOwner` names, or returns null where the branch has none in that
   * state or the read fails.
   */
  getPullRequestNumber(options: PullRequestNumberOptions): null | number;
  /**
   * Reads a pull request's status: its branches, checks, mergeability, reviews and activity.
   */
  getPullRequestStatus(
    options: PullRequestStatusOptions,
  ): Result<PullRequestStatusInput, GraphqlReadError>;
  /**
   * Reads a pull request's review threads, following every page of the threads and of each
   * thread's comments.
   */
  getReviewThreads(
    options: PullRequestFeedbackOptions,
  ): Result<readonly FeedbackThreadInput[], GraphqlReadError>;
}

/**
 * Defines the commit {@link GitClient.commitPatch} writes: a patch file applied to a parent commit,
 * with no working tree and no hook involved.
 */
export interface PatchCommitOptions {
  readonly author: { readonly email: string; readonly name: string };
  readonly message: string;
  readonly parent: string;
  /**
   * The absolute path of the patch file, as `git diff --binary` wrote it.
   */
  readonly patchPath: string;
}

/**
 * Defines the push {@link GitClient.pushCommitTo} makes of one commit to one branch.
 */
export interface CommitPushOptions {
  readonly branch: string;
  readonly commit: string;
  /**
   * Whether the push replaces whatever the branch holds.
   */
  readonly force?: boolean;
  /**
   * The remote's name or URL.
   */
  readonly remote: string;
  /**
   * The token the push authenticates with over HTTPS, handed to git through its environment and
   * never its arguments, or undefined to push with the checkout's own credentials.
   */
  readonly token?: string;
}

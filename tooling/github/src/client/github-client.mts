import { z } from 'zod';
import type { Result } from '@tooling/lib/errors';
import { parseJson } from '@tooling/lib/parse-json';
import {
  GitHubReadTimeoutMs,
  GitHubWriteTimeoutMs,
  PacedReviewCommentThreshold,
} from '@tooling/monorepo/config/github';
import { CiWorkflowName } from '@tooling/monorepo/config/pull-requests/landing';
import {
  ReviewWriteEndpoint,
  WriteMethod,
} from '@tooling/monorepo/config/pull-requests/review-write-classes';
import type {
  CiRunInput,
  CommitsSinceInput,
  FeedbackPendingCommentInput,
  FeedbackThreadInput,
  IPlanGitHub,
  IReviewFileClassificationsGitHub,
  IReviewPreparationGitHub,
  IRunGitHub,
  OpenPullRequestsOptions,
  PlanIssue,
  PlanIssueMatches,
  PlanIssueSearch,
  PlanPullRequest,
  PlanPullRequestChanges,
  PullRequestStatusInput,
  RepositoryBlobsOptions,
  ReviewPullRequestCoordinates,
  ReviewPullRequestSummary,
  RunGitHubSnapshot,
} from '@tooling/monorepo/model';
import {
  FeedbackPlacement,
  ReviewMergeState,
  RunGitHubResponseSchema,
} from '@tooling/monorepo/model';
import type {
  CommandNotStartedError,
  CommentBodyRead,
  CreateReviewOptions,
  DeleteCommentOptions,
  DeletePendingReviewOptions,
  EditIssueCommentOptions,
  EditReviewCommentOptions,
  EditReviewOptions,
  GetCommentOptions,
  GraphqlReadError,
  NewReviewComment,
  PostCommentOptions,
  PostedComment,
  PostedCommentError,
  PostedReview,
  PostReplyOptions,
  PullRequestFeedbackOptions,
  PullRequestFeedbackRead,
  PullRequestFeedbackReadOptions,
  PullRequestParticipants,
  ReviewStateOptions,
  ReviewStateRead,
  ReviewThreadPlacement,
  ReviewWriteRequest,
  SubmitReviewOptions,
  ViewerReview,
  ViewerReviewComment,
} from '@tooling/monorepo/model/github/client';
import {
  GitHubPullRequestState,
  GitHubRefusedError,
  ReviewWriteRoute,
  UnreadableResponseError,
  WriteCooldownError,
} from '@tooling/monorepo/model/github/client';
import type { AfterPushPullRequest } from '@tooling/monorepo/model/pr-workflow';

import type {
  Account,
  CreatedPullRequest,
  NewCommentReviewOptions,
  NewIssueOptions,
  NewLabelOptions,
  NewMilestoneOptions,
  NewPullRequestOptions,
  RepositoryBranch,
  RepositoryComparison,
  RepositoryComparisonOptions,
  RepositoryCoordinates,
  RepositoryIssue,
  RepositoryMilestone,
  RepositoryNumberOptions,
  RepositoryPullRequest,
  RepositoryRef,
  RepositoryRefOptions,
  RepositoryRefWriteOptions,
  RepositoryReview,
  RepositoryReviewComment,
  RepositoryWorkflow,
  RepositoryWorkflowRun,
  ReviewReplyOptions,
} from './repository-content.mts';
import type {
  PendingReviewNode,
  ReviewThreadNode,
  ThreadCommentNode,
  ViewerReviewCommentNode,
  ViewerReviewNode,
} from './schemas.mts';
import type {
  BranchPullRequestOptions,
  CiRunsOptions,
  CommitsSinceOptions,
  GitHubClientAtOptions,
  GitHubClientParts,
  GraphqlPage,
  IGitHubClient,
  IWriteCooldown,
  LineCommentPayload,
  NewReviewThreadOptions,
  PullRequestHeadBranchOptions,
  PullRequestNumberOptions,
  PullRequestStatusOptions,
  ReadPullRequestsOptions,
  ReviewLookupOptions,
  RunGh,
  RunGhChecked,
  RunGhCheckedOptions,
  SchemaOf,
} from './types.mts';

import { CommandError, gh, ghOrNull } from '../git/index.mts';
import {
  BaseRefTimeoutMs,
  BranchNamePattern,
  repositoryFlagsOf,
} from '../pull-requests/references.mts';

import {
  blobAliasOf,
  blobRepositoryVariablesOf,
  BlobsPerQuery,
  blobTextsQueryOf,
} from './blob-queries.mts';
import { commandResultOf } from './command-result-of.mts';
import {
  AddReviewThreadMutation,
  getPullRequestNumberReadJq,
  getPullRequestNumberReadRestState,
  ReviewThreadSubjectTypes,
} from './constants.mts';
import {
  ConversationCommentsQuery,
  PendingReviewCommentsQuery,
  PendingReviewsQuery,
  PullRequestHeaderQuery,
  ReviewThreadCommentsQuery,
  ReviewThreadsQuery,
  SubmittedReviewsQuery,
} from './feedback-queries.mts';
import {
  failureOf,
  graphqlResponseOf,
  includedResponseOf,
  responseOf,
} from './gh-api-responses.mts';
import { PacedReviewWriter } from './paced-review-writer.mts';
import {
  planIssueSearchOf,
  PlanIssueSearchQuery,
  PlanIssuesPerQuery,
  planIssuesQueryOf,
  planMatchingIssueSearchesOf,
  PlanMilestoneIssuesQuery,
  PlanOpenPullRequestsQuery,
  PlanPullRequestChangesQuery,
  PlanRepositoryVariables,
} from './plan-queries.mts';
import {
  AccountSchema,
  AnyResponseSchema,
  BranchSchema,
  CollaboratorSchema,
  ComparisonSchema,
  CreatedIdSchema,
  CreatedNumberSchema,
  CreatedPullRequestSchema,
  IssueSchema,
  LabelSchema,
  MilestoneSchema,
  PullRequestSchema,
  RefSchema,
  ReviewCommentSchema,
  ReviewSchema,
  WorkflowRunsSchema,
  WorkflowsSchema,
} from './repository-content.mts';
import {
  ReviewRequestsQuery,
  ReviewStateHeaderQuery,
  ViewerReviewCommentsQuery,
  ViewerReviewsQuery,
} from './review-state-queries.mts';
import { RunSnapshotQuery } from './run-queries.mts';
import {
  AddedReviewThreadSchema,
  BlobTextsSchema,
  BranchPullRequestSchema,
  CiRunsSchema,
  CommentBodyResponseSchema,
  CommentResponseSchema,
  CommitCheckContextsPageSchema,
  CommitsSinceSchema,
  ConversationCommentsPageSchema,
  GraphqlErrorsSchema,
  PendingReviewCommentsPageSchema,
  PendingReviewsPageSchema,
  PlanIssuesByNumberSchema,
  PlanIssueSearchPageSchema,
  PlanMilestoneIssuesPageSchema,
  PlanNoPullRequestSchema,
  PlanNotFoundErrorsSchema,
  PlanOpenPullRequestsPageSchema,
  PlanPullRequestChangesSchema,
  PlanPullRequestPathsPageSchema,
  PullRequestHeaderSchema,
  PullRequestStatusSchema,
  ReviewRequestsPageSchema,
  ReviewResponseSchema,
  ReviewStateHeaderSchema,
  ReviewThreadCommentsPageSchema,
  ReviewThreadsPageSchema,
  SubmittedReviewsPageSchema,
  ViewerReviewCommentsPageSchema,
  ViewerReviewsPageSchema,
} from './schemas.mts';
import { CommitCheckContextsQuery, PullRequestStatusQuery } from './status-queries.mts';

const ListedFields = 'number,title,isDraft,author,baseRefName,headRefName,headRefOid';

const CiRunFields = 'status,conclusion,headSha,url';

const CiRunsLimit = '20';

const CompareCommitsLimit = '250';

const RewrittenBaseHttpStatuses: ReadonlySet<number> = new Set([404, 422]);

interface WriteOptions extends ReviewWriteRequest {
  readonly body: string;
}

interface SendOptions<Output> {
  readonly method: WriteMethod;
  readonly path: string;
  readonly payload: object;
  readonly schema: SchemaOf<Output>;
}

interface CommentThread {
  readonly placement: ReviewThreadPlacement;
  readonly side: ReviewThreadNode['diffSide'];
}

interface SweptThread extends Omit<ReviewThreadNode, 'comments'> {
  readonly comments: readonly ThreadCommentNode[];
}

const feedbackThreadOf = ({
  comments,
  id,
  isOutdated,
  isResolved,
  line,
  path,
  resolvedBy,
  subjectType,
}: SweptThread): FeedbackThreadInput => ({
  comments: comments.flatMap(({ comment, isPending }) => (isPending ? [] : [comment])),
  id,
  isOutdated,
  isResolved,
  line,
  path,
  resolvedBy,
  subjectType,
});

const commentThreadsOf = (threads: readonly SweptThread[]): ReadonlyMap<number, CommentThread> =>
  new Map(
    threads.flatMap(({ comments, diffSide, id, isResolved }) =>
      comments.flatMap(({ comment }) =>
        comment.id === null
          ? []
          : [[comment.id, { placement: { isResolved, threadId: id }, side: diffSide }] as const],
      ),
    ),
  );

const placedCommentOf = (
  { fileLine, ...comment }: ViewerReviewCommentNode,
  thread: CommentThread | undefined,
): ViewerReviewComment => {
  if (thread === undefined) {
    return { ...comment, anchor: null, placement: null };
  }
  return {
    ...comment,
    anchor: fileLine === null ? null : { ...fileLine, side: thread.side },
    placement: thread.placement,
  };
};

interface QueryOptions<Output> {
  readonly query: string;
  readonly schema: SchemaOf<Output>;
  readonly variables: readonly string[];
}

interface ReadPagesFromOptions<Node> {
  readonly query: string;
  readonly schema: SchemaOf<GraphqlPage<Node>>;
  readonly variables: readonly string[];
}

interface ReadPagesOptions<Node> extends ReadPagesFromOptions<Node> {
  readonly after?: string;
}

const variablesOf = ({ owner, pullRequest, repo }: PullRequestFeedbackOptions): string[] => [
  '-f',
  `owner=${owner}`,
  '-f',
  `repo=${repo}`,
  '-F',
  `number=${pullRequest}`,
];

const sleepSynchronously = (milliseconds: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
};

const deletionArgsOf = (path: string): string[] => ['api', '--method', WriteMethod.Delete, path];

const deletedReviewArgsOf = ({
  owner,
  pullRequest,
  repo,
  reviewId,
}: DeletePendingReviewOptions): string[] =>
  deletionArgsOf(`repos/${owner}/${repo}/pulls/${pullRequest}/reviews/${reviewId}`);

const foundResponseOf = <Output,>(
  schema: SchemaOf<Output>,
  output: string,
): Result<Output, UnreadableResponseError> => {
  const { data, error } = parseJson(output);
  if (error !== undefined) {
    return { error: new UnreadableResponseError({ cause: error, detail: error.message }) };
  }
  const reported = GraphqlErrorsSchema.safeParse(data);
  if (reported.success && !PlanNotFoundErrorsSchema.safeParse(data).success) {
    return {
      error: new UnreadableResponseError({
        cause: reported.data,
        detail: reported.data.errors.map(({ message }) => message).join('; '),
      }),
    };
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return {
      error: new UnreadableResponseError({ cause: parsed.error, detail: parsed.error.message }),
    };
  }
  return { data: parsed.data };
};

/**
 * Recognizes GitHub's answer to a read of a pull request by a number that names an issue.
 *
 * GitHub answers such a read with a `NOT_FOUND` error rather than empty data, and `gh` then exits
 * non-zero and leaves the response body only on the failed command's standard output.
 */
const isNoPullRequestAnswer = (error: GraphqlReadError): boolean =>
  error instanceof CommandError &&
  PlanNoPullRequestSchema.safeParse(parseJson(error.stdout).data).success;

const discardedOutputOf = (
  output: Result<string, PostedCommentError>,
): Result<null, PostedCommentError> => {
  if (output.error !== undefined) {
    return output;
  }
  return { data: null };
};

/**
 * Defines the query for every author's open pull requests, newest first as `gh pr list` does.
 *
 * The cursor variable is named `$endCursor` because `gh api --paginate` follows pages only for a
 * GraphQL query that names it so, where the client's other queries name theirs `$cursor`.
 */
const OpenPullRequestsQuery = [
  'query($owner: String!, $repo: String!, $endCursor: String) {',
  'repository(owner: $owner, name: $repo) {',
  'pullRequests(states: OPEN, first: 100, after: $endCursor,',
  'orderBy: { field: CREATED_AT, direction: DESC }) {',
  'nodes { number title isDraft author { login } baseRefName headRefName headRefOid }',
  'pageInfo { hasNextPage endCursor } } } }',
].join(' ');

/**
 * Defines the paged response of {@link OpenPullRequestsQuery} as `gh api --slurp` prints it, an
 * array holding one response per page, flattened to the pull request nodes.
 */
const OpenPullRequestPagesSchema = z
  .array(
    z.object({
      data: z.object({
        repository: z.object({ pullRequests: z.object({ nodes: z.array(z.unknown()) }) }),
      }),
    }),
  )
  .transform(pages => pages.flatMap(({ data }) => data.repository.pullRequests.nodes));

const PullRequestSummarySchema = z
  .object({
    base: z.object({ ref: z.string(), repo: z.object({ full_name: z.string() }) }),
    draft: z.boolean(),
    head: z.object({
      ref: z.string(),
      repo: z.object({ full_name: z.string() }).nullable(),
      sha: z.string(),
    }),
    labels: z.array(z.object({ name: z.string() })),
    mergeable_state: z.nativeEnum(ReviewMergeState),
    number: z.number().int(),
    state: z.string(),
    title: z.string(),
    user: z.object({ login: z.string() }),
  })
  .transform(
    (raw): ReviewPullRequestSummary => ({
      author: raw.user.login,
      baseRef: raw.base.ref,
      baseRepository: raw.base.repo.full_name,
      headRef: raw.head.ref,
      headRepository: raw.head.repo?.full_name ?? null,
      headSha: raw.head.sha,
      isDraft: raw.draft,
      isOpen: raw.state === 'open',
      labels: raw.labels.map(({ name }) => name),
      mergeState: raw.mergeable_state,
      number: raw.number,
      title: raw.title,
    }),
  );

/**
 * Owns the tooling's reads from GitHub and its writes of pull request comments and reviews, made
 * through the GitHub CLI.
 *
 * A search of a plan's terms reads only the first page of each search and reports whether any
 * search had more, because GitHub allows 30 search requests a minute.
 *
 * It lists one author's open pull requests with `gh pr list`, and lists every author's through a
 * paged GraphQL read, because `gh pr list` can read every author's only under a limit that may
 * truncate the result.
 *
 * A comment write whose response carries an id that is not a positive integer fails as an
 * unreadable response, because the review ledger stores comment ids as integers and could not hold
 * another.
 *
 * The path of each route write comes from its template, as {@link ReviewWriteRoute} fills it, and a
 * failed write whose standard error ends in a 4xx status, or whose response body names a rate
 * limit, is returned as a {@link GitHubRefusedError}.
 *
 * A write is held back while the cooldown the client was built with records GitHub's secondary rate
 * limit as in effect, so a client built with no cooldown sends during one. A review carrying more
 * than {@link PacedReviewCommentThreshold} comments is posted through
 * {@link GitHubClient.pacedReviews}.
 */
export class GitHubClient
  implements
    IGitHubClient,
    IPlanGitHub,
    IReviewFileClassificationsGitHub,
    IReviewPreparationGitHub,
    IRunGitHub
{
  /**
   * The poster of a review one comment thread at a time, sending through this client's writes and
   * pacing on its cooldown, whatever the number of comments.
   */
  public readonly pacedReviews: PacedReviewWriter;
  readonly #cooldown: IWriteCooldown | null;
  readonly #run: RunGh;
  readonly #runChecked: RunGhChecked;

  private constructor({ cooldown, pause, run, runChecked }: GitHubClientParts) {
    this.#cooldown = cooldown;
    this.#run = run;
    this.#runChecked = runChecked;
    this.pacedReviews = PacedReviewWriter.of({
      cooldown,
      pause,
      steps: {
        addThread: thread => this.#addReviewThread(thread),
        createAtOnce: review => this.#createReviewAtOnce(review),
        deletePending: lookup => this.#deletedPending(lookup),
        readReview: lookup => this.#readReview(lookup),
        submit: submission => this.submitReview(submission),
      },
    });
  }

  public static at({
    cooldown,
    cwd,
    pause,
    run,
    runChecked,
    token,
  }: GitHubClientAtOptions): GitHubClient {
    const env = token === undefined ? undefined : { GH_TOKEN: token };
    return new GitHubClient({
      cooldown: cooldown ?? null,
      pause: pause ?? sleepSynchronously,
      run: run ?? (args => ghOrNull(args, { cwd, env })),
      runChecked:
        runChecked ??
        ((args, options) => commandResultOf(() => gh(args, { ...options, cwd, env }))),
    });
  }

  static #fileThreadsOf(comment: NewReviewComment): readonly NewReviewComment[] {
    switch (comment.subject) {
      case FeedbackPlacement.File:
        return [comment];
      case FeedbackPlacement.Line:
        return [];
    }
  }

  static #lineCommentPayloadsOf(comment: NewReviewComment): readonly LineCommentPayload[] {
    switch (comment.subject) {
      case FeedbackPlacement.File:
        return [];
      case FeedbackPlacement.Line:
        return [{ body: comment.body, line: comment.line, path: comment.path, side: comment.side }];
    }
  }

  static #threadLineArgsOf(comment: NewReviewComment): readonly string[] {
    switch (comment.subject) {
      case FeedbackPlacement.File:
        return [];
      case FeedbackPlacement.Line:
        return ['-F', `line=${comment.line}`, '-f', `side=${comment.side}`];
    }
  }

  public closeIssue({
    number,
    owner,
    repo,
  }: RepositoryNumberOptions): Result<null, PostedCommentError> {
    return this.#sendDiscarding({
      method: WriteMethod.Patch,
      path: `repos/${owner}/${repo}/issues/${number}`,
      payload: { state: 'closed' },
    });
  }

  public createCommentReview({
    body,
    comments,
    commitId,
    number,
    owner,
    repo,
  }: NewCommentReviewOptions): Result<number, PostedCommentError> {
    const created = this.#send({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/pulls/${number}/reviews`,
      payload: {
        body,
        comments: comments.map(comment => ({ ...comment, side: 'RIGHT' })),
        commit_id: commitId,
        event: 'COMMENT',
      },
      schema: CreatedIdSchema,
    });
    return created.error === undefined ? { data: created.data.id } : created;
  }

  public createIssue({
    body,
    labels,
    milestone,
    owner,
    repo,
    title,
  }: NewIssueOptions): Result<number, PostedCommentError> {
    const created = this.#send({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/issues`,
      payload: { body, labels, milestone, title },
      schema: CreatedNumberSchema,
    });
    return created.error === undefined ? { data: created.data.number } : created;
  }

  public createLabel({
    color,
    description,
    name,
    owner,
    repo,
  }: NewLabelOptions): Result<null, PostedCommentError> {
    return this.#sendDiscarding({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/labels`,
      payload: { color, description, name },
    });
  }

  public createMilestone({
    description,
    owner,
    repo,
    title,
  }: NewMilestoneOptions): Result<RepositoryMilestone, PostedCommentError> {
    return this.#send({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/milestones`,
      payload: { description, title },
      schema: MilestoneSchema,
    });
  }

  public createPullRequest({
    base,
    body,
    head,
    owner,
    repo,
    title,
  }: NewPullRequestOptions): Result<CreatedPullRequest, PostedCommentError> {
    return this.#send({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/pulls`,
      payload: { base, body, draft: false, head, title },
      schema: CreatedPullRequestSchema,
    });
  }

  public createRef({
    owner,
    ref,
    repo,
    sha,
  }: RepositoryRefWriteOptions): Result<null, PostedCommentError> {
    return this.#sendDiscarding({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/git/refs`,
      payload: { ref: `refs/${ref}`, sha },
    });
  }

  public createReview(options: CreateReviewOptions): Result<PostedReview, PostedCommentError> {
    if (options.comments.length <= PacedReviewCommentThreshold) {
      return this.#createReviewAtOnce(options);
    }
    return this.pacedReviews.create(options);
  }

  public createReviewReply({
    body,
    commentId,
    number,
    owner,
    repo,
  }: ReviewReplyOptions): Result<null, PostedCommentError> {
    return this.#sendDiscarding({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/pulls/${number}/comments/${commentId}/replies`,
      payload: { body },
    });
  }

  public deleteIssueComment(options: DeleteCommentOptions): Result<null, PostedCommentError> {
    return this.#commentDeleted(ReviewWriteEndpoint.IssueCommentEdit, options);
  }

  public deletePendingReview(
    options: DeletePendingReviewOptions,
  ): Result<null, PostedCommentError> {
    return this.#delete(deletedReviewArgsOf(options));
  }

  public deleteRef({ owner, ref, repo }: RepositoryRefOptions): Result<null, PostedCommentError> {
    return this.#delete(deletionArgsOf(`repos/${owner}/${repo}/git/refs/${ref}`));
  }

  public deleteReviewComment(options: DeleteCommentOptions): Result<null, PostedCommentError> {
    return this.#commentDeleted(ReviewWriteEndpoint.PullCommentEdit, options);
  }

  public editIssueComment({
    body,
    commentId,
    owner,
    repo,
  }: EditIssueCommentOptions): Result<PostedComment, PostedCommentError> {
    return this.#write({
      body,
      ...ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.IssueCommentEdit,
        owner,
        parts: { id: commentId },
        repo,
      }).request,
    });
  }

  public editReview({
    body,
    owner,
    pullRequest,
    repo,
    reviewId,
  }: EditReviewOptions): Result<PostedReview, PostedCommentError> {
    return this.#send({
      ...ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.ReviewEdit,
        owner,
        parts: { id: reviewId, number: pullRequest },
        repo,
      }).request,
      payload: { body },
      schema: ReviewResponseSchema,
    });
  }

  public editReviewComment({
    body,
    commentId,
    owner,
    repo,
  }: EditReviewCommentOptions): Result<PostedComment, PostedCommentError> {
    return this.#write({
      body,
      ...ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.PullCommentEdit,
        owner,
        parts: { id: commentId },
        repo,
      }).request,
    });
  }

  public findBlobTexts({ ids, repo }: RepositoryBlobsOptions): ReadonlyMap<string, string> {
    return new Map(
      Array.from({ length: Math.ceil(ids.length / BlobsPerQuery) }, (_, chunk) =>
        this.#blobTextsOf({
          ids: ids.slice(chunk * BlobsPerQuery, (chunk + 1) * BlobsPerQuery),
          repo,
        }),
      ).flat(),
    );
  }

  public forceRef({
    owner,
    ref,
    repo,
    sha,
  }: RepositoryRefWriteOptions): Result<null, PostedCommentError> {
    return this.#sendDiscarding({
      method: WriteMethod.Patch,
      path: `repos/${owner}/${repo}/git/refs/${ref}`,
      payload: { force: true, sha },
    });
  }

  public getBranchPullRequest({
    branch,
    remoteUrl,
  }: BranchPullRequestOptions): AfterPushPullRequest | null {
    if (!BranchNamePattern.test(branch)) {
      return null;
    }
    const output = this.#execute(
      [
        'pr',
        'view',
        branch,
        ...repositoryFlagsOf(remoteUrl),
        '--json',
        'baseRefName,isDraft,mergeable,number,state',
      ],
      { timeout: BaseRefTimeoutMs },
    );
    if (output.error !== undefined) {
      return null;
    }
    return responseOf(BranchPullRequestSchema, output.data).data ?? null;
  }

  public getCiRuns(options: CiRunsOptions): Result<readonly CiRunInput[], GraphqlReadError> {
    return this.#read(
      [
        'run',
        'list',
        '--workflow',
        CiWorkflowName,
        ...('branch' in options
          ? ['--branch', options.branch, '--event', 'push']
          : ['--commit', options.commit]),
        '--limit',
        CiRunsLimit,
        '--json',
        CiRunFields,
      ],
      CiRunsSchema,
    );
  }

  public getCommitsSince({
    base,
    head,
    owner,
    repo,
  }: CommitsSinceOptions): Result<CommitsSinceInput, GraphqlReadError> {
    const comparison = this.#read(
      ['api', `repos/${owner}/${repo}/compare/${base}...${head}?per_page=${CompareCommitsLimit}`],
      CommitsSinceSchema,
    );
    if (
      comparison.error instanceof GitHubRefusedError &&
      RewrittenBaseHttpStatuses.has(comparison.error.httpStatus)
    ) {
      return { data: { commits: [], isRewritten: true } };
    }
    return comparison;
  }

  public getIssueComment({
    commentId,
    owner,
    repo,
  }: GetCommentOptions): Result<CommentBodyRead, GraphqlReadError> {
    return this.#readComment(`repos/${owner}/${repo}/issues/comments/${commentId}`);
  }

  public getOpenPullRequests({ author, limit, search }: OpenPullRequestsOptions): null | string {
    if (author === undefined && search === undefined) {
      return this.#allOpenPullRequests();
    }
    return this.#run([
      'pr',
      'list',
      ...(author === undefined ? [] : ['--author', author]),
      '--state',
      GitHubPullRequestState.Open,
      ...(search === undefined ? [] : ['--search', search]),
      '--limit',
      limit,
      '--json',
      ListedFields,
    ]);
  }

  public getPullRequestFeedback({
    participants,
    ...options
  }: PullRequestFeedbackReadOptions): Result<PullRequestFeedbackRead, GraphqlReadError> {
    const variables = variablesOf(options);
    const header: Result<PullRequestParticipants, GraphqlReadError> =
      participants === undefined
        ? this.#query({ query: PullRequestHeaderQuery, schema: PullRequestHeaderSchema, variables })
        : { data: participants };
    if (header.error !== undefined) {
      return header;
    }
    const reviews = this.#readPages({
      query: SubmittedReviewsQuery,
      schema: SubmittedReviewsPageSchema,
      variables,
    });
    if (reviews.error !== undefined) {
      return reviews;
    }
    const comments = this.#readPages({
      query: ConversationCommentsQuery,
      schema: ConversationCommentsPageSchema,
      variables,
    });
    if (comments.error !== undefined) {
      return comments;
    }
    const pendingReviews = this.#readPages({
      query: PendingReviewsQuery,
      schema: PendingReviewsPageSchema,
      variables,
    });
    if (pendingReviews.error !== undefined) {
      return pendingReviews;
    }
    const pendingComments: FeedbackPendingCommentInput[] = [];
    for (const review of pendingReviews.data) {
      const reviewComments = this.#pendingCommentsOf(review);
      if (reviewComments.error !== undefined) {
        return reviewComments;
      }
      pendingComments.push(...reviewComments.data);
    }
    return {
      data: {
        author: header.data.author,
        comments: comments.data,
        pendingComments,
        reviews: reviews.data,
        viewer: header.data.viewer,
      },
    };
  }

  public getPullRequestHeadBranch({
    number,
    owner,
    repo,
  }: PullRequestHeadBranchOptions): null | string {
    return this.#readPullRequests({ jq: '.head.ref', number, owner, repo });
  }

  public getPullRequestNumber(options: PullRequestNumberOptions): null | number {
    const number = Number(
      this.#readPullRequests({ ...options, jq: getPullRequestNumberReadJq(options.state) }),
    );
    return Number.isInteger(number) && number > 0 ? number : null;
  }

  public getPullRequestStatus(
    options: PullRequestStatusOptions,
  ): Result<PullRequestStatusInput, GraphqlReadError> {
    const status = this.#query({
      query: PullRequestStatusQuery,
      schema: PullRequestStatusSchema,
      variables: variablesOf(options),
    });
    if (status.error !== undefined) {
      return status;
    }
    if (
      status.data.checks.commitOid !== null &&
      status.data.checks.commitOid !== status.data.headSha
    ) {
      return {
        error: new UnreadableResponseError({
          detail: 'the checks read belong to a different commit than the head',
        }),
      };
    }
    const checks = this.#readPagesFrom(status.data.checks, {
      query: CommitCheckContextsQuery,
      schema: CommitCheckContextsPageSchema,
      variables: [
        '-f',
        `owner=${options.owner}`,
        '-f',
        `repo=${options.repo}`,
        '-f',
        `oid=${status.data.headSha}`,
      ],
    });
    if (checks.error !== undefined) {
      return checks;
    }
    return { data: { ...status.data, checks: checks.data } };
  }

  public getPullRequestSummary({
    owner,
    pullRequest,
    repo,
  }: ReviewPullRequestCoordinates): Result<ReviewPullRequestSummary, GraphqlReadError> {
    return this.#read(
      ['api', `repos/${owner}/${repo}/pulls/${pullRequest}`],
      PullRequestSummarySchema,
    );
  }

  public getReviewComment({
    commentId,
    owner,
    repo,
  }: GetCommentOptions): Result<CommentBodyRead, GraphqlReadError> {
    return this.#readComment(`repos/${owner}/${repo}/pulls/comments/${commentId}`);
  }

  public getReviewState(options: ReviewStateOptions): Result<ReviewStateRead, GraphqlReadError> {
    const variables = variablesOf(options);
    const header = this.#query({
      query: ReviewStateHeaderQuery,
      schema: ReviewStateHeaderSchema,
      variables,
    });
    if (header.error !== undefined) {
      return header;
    }
    const requests = this.#readPages({
      query: ReviewRequestsQuery,
      schema: ReviewRequestsPageSchema,
      variables,
    });
    if (requests.error !== undefined) {
      return requests;
    }
    const reviews = this.#readPages({
      query: ViewerReviewsQuery,
      schema: ViewerReviewsPageSchema,
      variables: [...variables, '-f', `author=${header.data.viewer}`],
    });
    if (reviews.error !== undefined) {
      return reviews;
    }
    const threads = this.#reviewThreadsOf(options);
    if (threads.error !== undefined) {
      return threads;
    }
    const commentThreads = commentThreadsOf(threads.data);
    const viewerReviews: ViewerReview[] = [];
    for (const review of reviews.data) {
      const viewerReview = this.#viewerReviewOf(review, commentThreads);
      if (viewerReview.error !== undefined) {
        return viewerReview;
      }
      viewerReviews.push(viewerReview.data);
    }
    return {
      data: {
        ...header.data,
        isReviewRequested: requests.data.includes(header.data.viewer),
        reviews: viewerReviews,
        threads: threads.data.map(feedbackThreadOf),
      },
    };
  }

  public getReviewThreads(
    options: PullRequestFeedbackOptions,
  ): Result<readonly FeedbackThreadInput[], GraphqlReadError> {
    const threads = this.#reviewThreadsOf(options);
    if (threads.error !== undefined) {
      return threads;
    }
    return { data: threads.data.map(feedbackThreadOf) };
  }

  public getSignedInLogin(): null | string {
    return this.#run(['api', 'user', '--jq', '.login'])?.trim() ?? null;
  }

  public postComment({
    body,
    owner,
    pullRequest,
    repo,
  }: PostCommentOptions): Result<PostedComment, PostedCommentError> {
    return this.#write({
      body,
      ...ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.IssueComment,
        owner,
        parts: { number: pullRequest },
        repo,
      }).request,
    });
  }

  public postReply({
    body,
    commentId,
    owner,
    pullRequest,
    repo,
  }: PostReplyOptions): Result<PostedComment, PostedCommentError> {
    return this.#write({
      body,
      ...ReviewWriteRoute.of({
        endpoint: ReviewWriteEndpoint.PullCommentReply,
        owner,
        parts: { id: commentId, number: pullRequest },
        repo,
      }).request,
    });
  }

  public readAccount(login: string): Result<Account, GraphqlReadError> {
    return this.#read(['api', `users/${login}`], AccountSchema);
  }

  public readBranches({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryBranch[], GraphqlReadError> {
    return this.#readList(`repos/${owner}/${repo}/branches?per_page=100`, BranchSchema);
  }

  public readCollaborators({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly string[], GraphqlReadError> {
    return this.#readList(`repos/${owner}/${repo}/collaborators?per_page=100`, CollaboratorSchema);
  }

  public readComparison({
    base,
    head,
    owner,
    repo,
  }: RepositoryComparisonOptions): Result<RepositoryComparison, GraphqlReadError> {
    return this.#read(
      ['api', `repos/${owner}/${repo}/compare/${base}...${head}?per_page=250`],
      ComparisonSchema,
    );
  }

  public readIssues(numbers: readonly number[]): Result<readonly PlanIssue[], GraphqlReadError> {
    const issues: PlanIssue[] = [];
    for (let start = 0; start < numbers.length; start += PlanIssuesPerQuery) {
      const chunk = this.#queryFound({
        query: planIssuesQueryOf(numbers.slice(start, start + PlanIssuesPerQuery)),
        schema: PlanIssuesByNumberSchema,
        variables: PlanRepositoryVariables,
      });
      if (chunk.error !== undefined) {
        return chunk;
      }
      issues.push(...chunk.data);
    }
    return { data: issues };
  }

  public readIssuesAndPullRequests({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryIssue[], GraphqlReadError> {
    return this.#readList(`repos/${owner}/${repo}/issues?state=all&per_page=100`, IssueSchema);
  }

  public readLabels({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly string[], GraphqlReadError> {
    return this.#readList(`repos/${owner}/${repo}/labels?per_page=100`, LabelSchema);
  }

  public readMatchingRefs({
    owner,
    ref,
    repo,
  }: RepositoryRefOptions): Result<readonly RepositoryRef[], GraphqlReadError> {
    return this.#readList(`repos/${owner}/${repo}/git/matching-refs/${ref}`, RefSchema);
  }

  public readMilestoneIssues(milestone: number): Result<readonly PlanIssue[], GraphqlReadError> {
    return this.#readPages({
      query: PlanMilestoneIssuesQuery,
      schema: PlanMilestoneIssuesPageSchema,
      variables: [...PlanRepositoryVariables, '-F', `milestone=${milestone}`],
    });
  }

  public readMilestones({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryMilestone[], GraphqlReadError> {
    return this.#readList(
      `repos/${owner}/${repo}/milestones?state=all&per_page=100`,
      MilestoneSchema,
    );
  }

  public readOpenPullRequests(): Result<readonly PlanPullRequest[], GraphqlReadError> {
    const nodes = this.#readPages({
      query: PlanOpenPullRequestsQuery,
      schema: PlanOpenPullRequestsPageSchema,
      variables: PlanRepositoryVariables,
    });
    if (nodes.error !== undefined) {
      return nodes;
    }
    const pullRequests: PlanPullRequest[] = [];
    for (const { hasMorePaths, pullRequest } of nodes.data) {
      if (hasMorePaths) {
        const changes = this.readPullRequestChanges(pullRequest.number);
        if (changes.error !== undefined) {
          return changes;
        }
        pullRequests.push({ ...pullRequest, paths: changes.data.paths });
      } else {
        pullRequests.push(pullRequest);
      }
    }
    return { data: pullRequests };
  }

  public readPullRequestChanges(
    pullRequest: number,
  ): Result<PlanPullRequestChanges, GraphqlReadError> {
    const variables = [...PlanRepositoryVariables, '-F', `number=${pullRequest}`];
    const firstPage = this.#query({
      query: PlanPullRequestChangesQuery,
      schema: PlanPullRequestChangesSchema,
      variables,
    });
    if (firstPage.error !== undefined) {
      return isNoPullRequestAnswer(firstPage.error)
        ? { data: { isMerged: false, paths: [] } }
        : firstPage;
    }
    const paths = this.#readPagesFrom(firstPage.data.files, {
      query: PlanPullRequestChangesQuery,
      schema: PlanPullRequestPathsPageSchema,
      variables,
    });
    if (paths.error !== undefined) {
      return paths;
    }
    return { data: { isMerged: firstPage.data.isMerged, paths: paths.data } };
  }

  public readPullRequests({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryPullRequest[], GraphqlReadError> {
    return this.#readList(`repos/${owner}/${repo}/pulls?state=all&per_page=100`, PullRequestSchema);
  }

  public readReviewComments({
    number,
    owner,
    repo,
  }: RepositoryNumberOptions): Result<readonly RepositoryReviewComment[], GraphqlReadError> {
    return this.#readList(
      `repos/${owner}/${repo}/pulls/${number}/comments?per_page=100`,
      ReviewCommentSchema,
    );
  }

  public readReviews({
    number,
    owner,
    repo,
  }: RepositoryNumberOptions): Result<readonly RepositoryReview[], GraphqlReadError> {
    return this.#readList(
      `repos/${owner}/${repo}/pulls/${number}/reviews?per_page=100`,
      ReviewSchema,
    );
  }

  public readViewer(): Result<Account, GraphqlReadError> {
    return this.#read(['api', 'user'], AccountSchema);
  }

  public readWorkflowRuns({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryWorkflowRun[], GraphqlReadError> {
    return this.#read(
      ['api', `repos/${owner}/${repo}/actions/runs?per_page=50`],
      WorkflowRunsSchema,
    );
  }

  public readWorkflows({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryWorkflow[], GraphqlReadError> {
    return this.#read(['api', `repos/${owner}/${repo}/actions/workflows`], WorkflowsSchema);
  }

  public readRunSnapshot(): Result<RunGitHubSnapshot, GraphqlReadError> {
    return this.#query({
      query: RunSnapshotQuery,
      schema: RunGitHubResponseSchema,
      variables: PlanRepositoryVariables,
    });
  }

  public searchIssues(text: string): Result<readonly PlanIssue[], GraphqlReadError> {
    return this.#readPages({
      query: PlanIssueSearchQuery,
      schema: PlanIssueSearchPageSchema,
      variables: ['-F', `search=${planIssueSearchOf(text)}`],
    });
  }

  public searchIssuesMatching(search: PlanIssueSearch): Result<PlanIssueMatches, GraphqlReadError> {
    const issues = new Map<number, PlanIssue>();
    let isTruncated = false;
    for (const text of planMatchingIssueSearchesOf(search)) {
      const page = this.#query({
        query: PlanIssueSearchQuery,
        schema: PlanIssueSearchPageSchema,
        variables: ['-F', `search=${text}`],
      });
      if (page.error !== undefined) {
        return page;
      }
      isTruncated ||= page.data.pageInfo.hasNextPage;
      for (const issue of page.data.nodes) {
        issues.set(issue.number, issue);
      }
    }
    return { data: { issues: [...issues.values()], isTruncated } };
  }

  public submitReview({
    body,
    event,
    owner,
    pullRequest,
    repo,
    reviewId,
  }: SubmitReviewOptions): Result<PostedReview, PostedCommentError> {
    return this.#send({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/pulls/${pullRequest}/reviews/${reviewId}/events`,
      payload: { body, event },
      schema: ReviewResponseSchema,
    });
  }

  #addReviewThread({
    comment,
    reviewNodeId,
  }: NewReviewThreadOptions): Result<string, PostedCommentError> {
    const output = this.#executeWrite(
      [
        'api',
        'graphql',
        '-f',
        `query=${AddReviewThreadMutation}`,
        '-f',
        `reviewId=${reviewNodeId}`,
        '-f',
        `path=${comment.path}`,
        ...GitHubClient.#threadLineArgsOf(comment),
        '-f',
        `body=${comment.body}`,
        '-f',
        `subjectType=${ReviewThreadSubjectTypes[comment.subject]}`,
      ],
      { timeout: GitHubWriteTimeoutMs },
    );
    if (output.error !== undefined) {
      return output;
    }
    return graphqlResponseOf(AddedReviewThreadSchema, output.data);
  }

  /**
   * Reads every page of every author's open pull requests.
   *
   * Only this read pages, because GitHub's GraphQL list of a repository's pull requests cannot
   * filter by author.
   */
  #allOpenPullRequests(): null | string {
    const output = this.#run([
      'api',
      'graphql',
      '--paginate',
      '--slurp',
      '-F',
      'owner={owner}',
      '-F',
      'repo={repo}',
      '-f',
      `query=${OpenPullRequestsQuery}`,
    ]);
    if (output === null) {
      return null;
    }
    const pages = responseOf(OpenPullRequestPagesSchema, output);
    return pages.error === undefined ? JSON.stringify(pages.data) : null;
  }

  #blobTextsOf({ ids, repo }: RepositoryBlobsOptions): (readonly [string, string])[] {
    const texts = this.#query({
      query: blobTextsQueryOf(ids),
      schema: BlobTextsSchema,
      variables: blobRepositoryVariablesOf(repo),
    });
    if (texts.error !== undefined) {
      return [];
    }
    return ids.flatMap((id, index) => {
      const text = texts.data.get(blobAliasOf(index));
      return text === undefined ? [] : [[id, text] as const];
    });
  }

  #commentDeleted(
    endpoint:
      | typeof ReviewWriteEndpoint.IssueCommentEdit
      | typeof ReviewWriteEndpoint.PullCommentEdit,
    { commentId, owner, repo }: DeleteCommentOptions,
  ): Result<null, PostedCommentError> {
    return this.#delete(
      deletionArgsOf(
        ReviewWriteRoute.of({ endpoint, owner, parts: { id: commentId }, repo }).request.path,
      ),
    );
  }

  #createdReview({
    body,
    comments,
    commitId,
    event,
    owner,
    pullRequest,
    repo,
  }: CreateReviewOptions): Result<PostedReview, PostedCommentError> {
    return this.#send({
      method: WriteMethod.Post,
      path: `repos/${owner}/${repo}/pulls/${pullRequest}/reviews`,
      payload: {
        body,
        comments: comments.flatMap(GitHubClient.#lineCommentPayloadsOf),
        commit_id: commitId,
        event: event ?? undefined,
      },
      schema: ReviewResponseSchema,
    });
  }

  #createReviewAtOnce(options: CreateReviewOptions): Result<PostedReview, PostedCommentError> {
    const fileThreads = options.comments.flatMap(GitHubClient.#fileThreadsOf);
    if (fileThreads.length === 0) {
      return this.#createdReview(options);
    }
    return this.#createReviewWithFileThreads(options, fileThreads);
  }

  /**
   * Posts a review that carries a file comment by way of a pending review, abandoning that review
   * where a thread or the submission fails.
   *
   * GitHub's create-review call takes no subject type for its comments, so a thread on a file
   * rather than a line can only be added to a pending review, through `addPullRequestReviewThread`
   * with the `FILE` subject type.
   */
  #createReviewWithFileThreads(
    options: CreateReviewOptions,
    fileThreads: readonly NewReviewComment[],
  ): Result<PostedReview, PostedCommentError> {
    const pending = this.#createdReview({ ...options, event: null });
    if (pending.error !== undefined) {
      return pending;
    }
    const lookup: ReviewLookupOptions = {
      owner: options.owner,
      pullRequest: options.pullRequest,
      repo: options.repo,
      reviewId: pending.data.id,
    };
    for (const comment of fileThreads) {
      const thread = this.#addReviewThread({ comment, reviewNodeId: pending.data.nodeId });
      if (thread.error !== undefined) {
        return this.pacedReviews.abandon(lookup, thread.error);
      }
    }
    if (options.event === null) {
      return pending;
    }
    const submitted = this.submitReview({ ...lookup, body: options.body, event: options.event });
    if (submitted.error !== undefined) {
      return this.pacedReviews.abandon(lookup, submitted.error);
    }
    return submitted;
  }

  #delete(args: readonly string[]): Result<null, PostedCommentError> {
    return discardedOutputOf(this.#executeWrite(args, { timeout: GitHubWriteTimeoutMs }));
  }

  #deletedPending(lookup: ReviewLookupOptions): Result<null, PostedCommentError> {
    return discardedOutputOf(
      this.#executeRecorded(deletedReviewArgsOf(lookup), { timeout: GitHubWriteTimeoutMs }),
    );
  }

  #execute(
    args: readonly string[],
    options: RunGhCheckedOptions,
  ): Result<string, CommandError | CommandNotStartedError | GitHubRefusedError> {
    const output = this.#runChecked(args, options);
    if (output.error !== undefined) {
      return { error: failureOf(output.error) };
    }
    return output;
  }

  /**
   * Sends a write even while the cooldown records a block, and records in the cooldown any
   * rate-limit refusal GitHub answers it with.
   */
  #executeRecorded(
    args: readonly string[],
    options: RunGhCheckedOptions,
  ): Result<string, PostedCommentError> {
    const output = this.#execute([...args, '--include'], options);
    if (output.error === undefined) {
      return { data: includedResponseOf(output.data).body };
    }
    this.#recordRateLimit(output.error);
    return output;
  }

  #executeWrite(
    args: readonly string[],
    options: RunGhCheckedOptions,
  ): Result<string, PostedCommentError> {
    const blockedUntil = this.#cooldown?.state().blockedUntil ?? null;
    if (blockedUntil !== null) {
      return { error: new WriteCooldownError({ blockedUntil }) };
    }
    return this.#executeRecorded(args, options);
  }

  #pendingCommentsOf(
    review: PendingReviewNode,
  ): Result<readonly FeedbackPendingCommentInput[], GraphqlReadError> {
    if (!review.comments.pageInfo.hasNextPage) {
      return { data: review.comments.nodes };
    }
    return this.#readPages({
      query: PendingReviewCommentsQuery,
      schema: PendingReviewCommentsPageSchema,
      variables: ['-f', `id=${review.id}`],
    });
  }

  #query<Output>({
    query,
    schema,
    variables,
  }: QueryOptions<Output>): Result<Output, GraphqlReadError> {
    const output = this.#execute(['api', 'graphql', '-f', `query=${query}`, ...variables], {
      timeout: GitHubReadTimeoutMs,
    });
    if (output.error !== undefined) {
      return output;
    }
    return graphqlResponseOf(schema, output.data);
  }

  #queryFound<Output>({
    query,
    schema,
    variables,
  }: QueryOptions<Output>): Result<Output, GraphqlReadError> {
    const output = this.#execute(['api', 'graphql', '-f', `query=${query}`, ...variables], {
      timeout: GitHubReadTimeoutMs,
    });
    if (output.error === undefined) {
      return foundResponseOf(schema, output.data);
    }
    if (!(output.error instanceof CommandError) || output.error.stdout === '') {
      return output;
    }
    const found = foundResponseOf(schema, output.error.stdout);
    return found.error === undefined ? found : output;
  }

  #read<Output>(
    args: readonly string[],
    schema: SchemaOf<Output>,
  ): Result<Output, GraphqlReadError> {
    const output = this.#execute(args, { timeout: GitHubReadTimeoutMs });
    if (output.error !== undefined) {
      return output;
    }
    return responseOf(schema, output.data);
  }

  #readComment(path: string): Result<CommentBodyRead, GraphqlReadError> {
    const output = this.#execute(['api', path], { timeout: GitHubReadTimeoutMs });
    if (output.error !== undefined) {
      return output;
    }
    const { data, error } = parseJson(output.data);
    if (error !== undefined) {
      return { error: new UnreadableResponseError({ cause: error, detail: error.message }) };
    }
    const parsed = CommentBodyResponseSchema.safeParse(data);
    if (!parsed.success) {
      return {
        error: new UnreadableResponseError({ cause: parsed.error, detail: parsed.error.message }),
      };
    }
    return { data: parsed.data };
  }

  #readList<Item>(path: string, schema: SchemaOf<Item>): Result<readonly Item[], GraphqlReadError> {
    const pages = this.#read(['api', '--paginate', '--slurp', path], z.array(z.array(schema)));
    if (pages.error !== undefined) {
      return pages;
    }
    return { data: pages.data.flat() };
  }

  #readPages<Node>({
    after,
    query,
    schema,
    variables,
  }: ReadPagesOptions<Node>): Result<readonly Node[], GraphqlReadError> {
    const page = this.#query({
      query,
      schema,
      variables: after === undefined ? variables : [...variables, '-f', `cursor=${after}`],
    });
    if (page.error !== undefined) {
      return page;
    }
    return this.#readPagesFrom(page.data, { query, schema, variables });
  }

  #readPagesFrom<Node>(
    { nodes, pageInfo }: GraphqlPage<Node>,
    { query, schema, variables }: ReadPagesFromOptions<Node>,
  ): Result<readonly Node[], GraphqlReadError> {
    if (!pageInfo.hasNextPage) {
      return { data: nodes };
    }
    if (pageInfo.endCursor === null) {
      return {
        error: new UnreadableResponseError({
          detail: 'a page reported a next page and no cursor to read it from',
        }),
      };
    }
    const rest = this.#readPages({ after: pageInfo.endCursor, query, schema, variables });
    if (rest.error !== undefined) {
      return rest;
    }
    return { data: [...nodes, ...rest.data] };
  }

  /**
   * Reads one pull request, or the pull requests a branch and a state select, through GitHub's REST
   * API, and returns the output of the `jq` filter, or null where the read fails or prints nothing.
   */
  #readPullRequests({
    branch,
    headOwner,
    jq,
    number,
    owner,
    repo,
    state,
  }: ReadPullRequestsOptions): null | string {
    const output = this.#run([
      'api',
      '--method',
      'GET',
      `repos/${owner}/${repo}/pulls${number === undefined ? '' : `/${number}`}`,
      ...(state === undefined ? [] : ['-f', `state=${getPullRequestNumberReadRestState(state)}`]),
      ...(branch === undefined ? [] : ['-f', `head=${headOwner ?? owner}:${branch}`]),
      '--jq',
      jq,
    ])?.trim();
    return output === undefined || output === '' ? null : output;
  }

  #readReview({
    owner,
    pullRequest,
    repo,
    reviewId,
  }: ReviewLookupOptions): Result<PostedReview, GraphqlReadError> {
    return this.#read(
      ['api', `repos/${owner}/${repo}/pulls/${pullRequest}/reviews/${reviewId}`],
      ReviewResponseSchema,
    );
  }

  #recordRateLimit(error: PostedCommentError): void {
    if (error instanceof GitHubRefusedError && error.rateLimit !== null) {
      this.#cooldown?.recordRefusal(error.rateLimit);
    }
  }

  #reviewCommentsOf(
    review: ViewerReviewNode,
  ): Result<readonly ViewerReviewCommentNode[], GraphqlReadError> {
    if (!review.comments.pageInfo.hasNextPage) {
      return { data: review.comments.nodes };
    }
    return this.#readPages({
      query: ViewerReviewCommentsQuery,
      schema: ViewerReviewCommentsPageSchema,
      variables: ['-f', `id=${review.nodeId}`],
    });
  }

  #reviewThreadsOf(
    options: PullRequestFeedbackOptions,
  ): Result<readonly SweptThread[], GraphqlReadError> {
    const nodes = this.#readPages({
      query: ReviewThreadsQuery,
      schema: ReviewThreadsPageSchema,
      variables: variablesOf(options),
    });
    if (nodes.error !== undefined) {
      return nodes;
    }
    const threads: SweptThread[] = [];
    for (const node of nodes.data) {
      const thread = this.#threadOf(node);
      if (thread.error !== undefined) {
        return thread;
      }
      threads.push(thread.data);
    }
    return { data: threads };
  }

  /**
   * Sends a JSON document to a GitHub REST endpoint and reads the response with the given schema,
   * unless the client's cooldown records GitHub's secondary rate limit as in effect, where nothing
   * is sent.
   */
  #send<Output>({
    method,
    path,
    payload,
    schema,
  }: SendOptions<Output>): Result<Output, PostedCommentError> {
    const output = this.#executeWrite(['api', '--method', method, path, '--input', '-'], {
      input: JSON.stringify(payload),
      timeout: GitHubWriteTimeoutMs,
    });
    if (output.error !== undefined) {
      return output;
    }
    return responseOf(schema, output.data);
  }

  #sendDiscarding(options: Omit<SendOptions<unknown>, 'schema'>): Result<null, PostedCommentError> {
    const sent = this.#send({ ...options, schema: AnyResponseSchema });
    return sent.error === undefined ? { data: null } : sent;
  }

  #threadOf({ comments, ...thread }: ReviewThreadNode): Result<SweptThread, GraphqlReadError> {
    if (!comments.pageInfo.hasNextPage) {
      return { data: { ...thread, comments: comments.nodes } };
    }
    const allComments = this.#readPages({
      query: ReviewThreadCommentsQuery,
      schema: ReviewThreadCommentsPageSchema,
      variables: ['-f', `id=${thread.id}`],
    });
    if (allComments.error !== undefined) {
      return allComments;
    }
    return { data: { ...thread, comments: allComments.data } };
  }

  #viewerReviewOf(
    review: ViewerReviewNode,
    threads: ReadonlyMap<number, CommentThread>,
  ): Result<ViewerReview, GraphqlReadError> {
    const comments = this.#reviewCommentsOf(review);
    if (comments.error !== undefined) {
      return comments;
    }
    return {
      data: {
        body: review.body,
        comments: comments.data.map(comment => placedCommentOf(comment, threads.get(comment.id))),
        commitSha: review.commitSha,
        id: review.id,
        nodeId: review.nodeId,
        state: review.state,
        submittedAt: review.submittedAt,
      },
    };
  }

  #write({ body, method, path }: WriteOptions): Result<PostedComment, PostedCommentError> {
    return this.#send({ method, path, payload: { body }, schema: CommentResponseSchema });
  }
}

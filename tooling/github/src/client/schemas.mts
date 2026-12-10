import { z } from 'zod';
import { PlanIssueKind, PlanIssueState } from '@tooling/monorepo/config/plans';
import type {
  CheckContextInput,
  CommitsSinceInput,
  FeedbackCommentInput,
  FeedbackPendingCommentInput,
  FeedbackReviewInput,
  PlanIssue,
  PullRequestActivityInput,
  PullRequestStatusInput,
} from '@tooling/monorepo/model';
import {
  FeedbackThreadSubject,
  MergeableState,
  PlanCommitSchema,
  SubmittedFeedbackReviewStates,
} from '@tooling/monorepo/model';
import type { PostedComment, PostedReview } from '@tooling/monorepo/model/github/client';
import {
  GitHubPullRequestState,
  NotStartedErrorCode,
  ReviewStateName,
} from '@tooling/monorepo/model/github/client';
import {
  DiffSide,
  TimestampSchema as LedgerTimestampSchema,
  ShaSchema,
} from '@tooling/monorepo/model/github/reviews/ledger';
import type { AfterPushPullRequest } from '@tooling/monorepo/model/pr-workflow';

import type {
  GraphqlPage,
  PlanPullRequestChangesPage,
  PlanPullRequestNode,
  PlanWireState,
} from './types.mts';

import {
  GhostLogin,
  GitHubMergeable,
  PendingCommentState,
  PullRequestMergeStatesByGitHubMergeable,
  RateLimitRemainingHeader,
  RateLimitResetHeader,
  WholeNumberText,
} from './constants.mts';
import { PlanWireStateNames } from './plan-queries.mts';

/**
 * Defines the cause a `gh` command that could not be started carries, as Node reports it.
 */
export const NotStartedCauseSchema = z.object({ code: z.nativeEnum(NotStartedErrorCode) });

/**
 * Defines the HTTP status of a refused write, as `gh` prints it.
 *
 * Only a 4xx status is a refusal, because a 5xx can arrive after GitHub created the comment.
 */
export const RefusedHttpStatusSchema = z.coerce.number().int().min(400).max(499);

/**
 * Defines the body of a refused request, as the GitHub REST API returns it.
 *
 * The shape is the one GitHub gives a validation failure, where an `errors` entry is either a
 * string or an object.
 */
export const RefusedBodySchema = z
  .object({
    errors: z
      .array(
        z.union([
          z.string(),
          z
            .object({
              code: z.string().optional(),
              field: z.string().optional(),
              message: z.string().optional(),
              resource: z.string().optional(),
            })
            .passthrough(),
        ]),
      )
      .optional(),
    message: z.string().optional(),
  })
  .passthrough();

/**
 * Defines a comment write's response, as the GitHub REST API returns it, reduced to the posted
 * comment's id and URL.
 */
export const CommentResponseSchema = z
  .object({ html_url: z.string(), id: z.number().int().positive() })
  .transform(({ html_url, id }): PostedComment => ({ id, url: html_url }));

/**
 * Defines the body of a GraphQL response that reports errors, as GitHub returns it.
 */
export const GraphqlErrorsSchema = z.object({
  errors: z.array(z.object({ message: z.string() })).min(1),
});

const RequiredDatabaseIdSchema = z.number().int().positive();

const DatabaseIdSchema = RequiredDatabaseIdSchema.nullable();

const TimestampSchema = z.string().datetime({ offset: true });

const LoginSchema = z
  .object({ login: z.string() })
  .nullable()
  .transform(author => author?.login ?? GhostLogin);

const BodySchema = z
  .string()
  .nullable()
  .transform(body => body ?? '');

/**
 * Defines a single comment's response, as the GitHub REST API returns it, reduced to the comment's
 * body, which is empty where GitHub reports none.
 */
export const CommentBodyResponseSchema = z.object({ body: BodySchema });

const PageInfoSchema = z.object({ endCursor: z.string().nullable(), hasNextPage: z.boolean() });

const connectionOf = <Node extends z.ZodTypeAny>(node: Node) =>
  z.object({ nodes: z.array(node), pageInfo: PageInfoSchema });

const pullRequestDataOf = <Shape extends z.ZodRawShape>(shape: Shape) =>
  z.object({
    data: z.object({ repository: z.object({ pullRequest: z.object(shape) }) }),
  });

const CommentNodeSchema = z
  .object({
    author: LoginSchema,
    body: BodySchema,
    createdAt: TimestampSchema,
    databaseId: DatabaseIdSchema,
    id: z.string(),
  })
  .transform(
    ({ author, body, createdAt, databaseId, id }): FeedbackCommentInput => ({
      author,
      body,
      createdAt,
      id: databaseId,
      nodeId: id,
    }),
  );

const ThreadCommentNodeSchema = z
  .object({
    author: LoginSchema,
    body: BodySchema,
    createdAt: TimestampSchema,
    databaseId: DatabaseIdSchema,
    id: z.string(),
    state: z.string(),
  })
  .transform(({ author, body, createdAt, databaseId, id, state }) => ({
    comment: {
      author,
      body,
      createdAt,
      id: databaseId,
      nodeId: id,
    } satisfies FeedbackCommentInput,
    isPending: state === PendingCommentState,
  }));

/**
 * Defines a review thread's comment, as the client reads it from a page of the thread's comments,
 * with whether it sits in a pending review.
 */
export type ThreadCommentNode = z.infer<typeof ThreadCommentNodeSchema>;

type UnreviewedPendingComment = Omit<FeedbackPendingCommentInput, 'reviewNodeId'>;

const reviewedPageOf = (
  reviewNodeId: string,
  { nodes, pageInfo }: GraphqlPage<UnreviewedPendingComment>,
): GraphqlPage<FeedbackPendingCommentInput> => ({
  nodes: nodes.map(node => ({ ...node, reviewNodeId })),
  pageInfo,
});

const PendingCommentNodeSchema = z
  .object({
    author: LoginSchema,
    body: BodySchema,
    createdAt: TimestampSchema,
    databaseId: DatabaseIdSchema,
    id: z.string(),
    line: z.number().int().nullable(),
    originalLine: z.number().int().nullable(),
    path: z.string().nullable(),
  })
  .transform(
    ({
      author,
      body,
      createdAt,
      databaseId,
      id,
      line,
      originalLine,
      path,
    }): UnreviewedPendingComment => ({
      author,
      body,
      createdAt,
      id: databaseId,
      line: line ?? originalLine,
      nodeId: id,
      path,
    }),
  );

const ReviewNodeSchema = z
  .object({
    author: LoginSchema,
    body: BodySchema,
    createdAt: TimestampSchema,
    databaseId: DatabaseIdSchema,
    id: z.string(),
    state: z.enum(SubmittedFeedbackReviewStates),
    submittedAt: TimestampSchema.nullable(),
  })
  .transform(
    ({ author, body, createdAt, databaseId, id, state, submittedAt }): FeedbackReviewInput => ({
      at: submittedAt ?? createdAt,
      author,
      body,
      id: databaseId,
      nodeId: id,
      state,
    }),
  );

const ReviewThreadNodeSchema = z
  .object({
    comments: connectionOf(ThreadCommentNodeSchema),
    diffSide: z.nativeEnum(DiffSide),
    id: z.string(),
    isOutdated: z.boolean(),
    isResolved: z.boolean(),
    line: z.number().int().nullable(),
    originalLine: z.number().int().nullable(),
    path: z.string().nullable(),
    resolvedBy: z
      .object({ login: z.string() })
      .nullable()
      .transform(resolver => resolver?.login ?? null),
    subjectType: z.nativeEnum(FeedbackThreadSubject),
  })
  .transform(({ line, originalLine, ...thread }) => ({ ...thread, line: line ?? originalLine }));

/**
 * Defines a review thread, as the client reads it from a page of a pull request's threads.
 */
export type ReviewThreadNode = z.infer<typeof ReviewThreadNodeSchema>;

const PendingReviewNodeSchema = z
  .object({
    comments: connectionOf(PendingCommentNodeSchema),
    id: z.string(),
  })
  .transform(({ comments, id }) => ({ comments: reviewedPageOf(id, comments), id }));

/**
 * Defines a pending review, as the client reads it from a page of a pull request's pending reviews.
 */
export type PendingReviewNode = z.infer<typeof PendingReviewNodeSchema>;

/**
 * Defines the pull request header response, as GitHub returns it, reduced to the pull request's
 * author and the signed-in viewer's login.
 */
export const PullRequestHeaderSchema = z
  .object({
    data: z.object({
      repository: z.object({ pullRequest: z.object({ author: LoginSchema }) }),
      viewer: z.object({ login: z.string() }),
    }),
  })
  .transform(({ data }) => ({
    author: data.repository.pullRequest.author,
    viewer: data.viewer.login,
  }));

/**
 * Defines one page of a pull request's review threads, as GitHub returns it.
 */
export const ReviewThreadsPageSchema = pullRequestDataOf({
  reviewThreads: connectionOf(ReviewThreadNodeSchema),
}).transform(({ data }) => data.repository.pullRequest.reviewThreads);

/**
 * Defines one page of a pull request's submitted reviews, as GitHub returns it.
 */
export const SubmittedReviewsPageSchema = pullRequestDataOf({
  reviews: connectionOf(ReviewNodeSchema),
}).transform(({ data }) => data.repository.pullRequest.reviews);

/**
 * Defines one page of a pull request's conversation comments, as GitHub returns it.
 */
export const ConversationCommentsPageSchema = pullRequestDataOf({
  comments: connectionOf(CommentNodeSchema),
}).transform(({ data }) => data.repository.pullRequest.comments);

/**
 * Defines one page of the viewer's pending reviews on a pull request, as GitHub returns it.
 */
export const PendingReviewsPageSchema = pullRequestDataOf({
  reviews: connectionOf(PendingReviewNodeSchema),
}).transform(({ data }) => data.repository.pullRequest.reviews);

/**
 * Defines one page of a review thread's comments, as GitHub returns it.
 */
export const ReviewThreadCommentsPageSchema = z
  .object({
    data: z.object({ node: z.object({ comments: connectionOf(ThreadCommentNodeSchema) }) }),
  })
  .transform(({ data }) => data.node.comments);

/**
 * Defines one page of a pending review's comments, as GitHub returns it, with each comment carrying
 * the id of the review that holds it.
 */
export const PendingReviewCommentsPageSchema = z
  .object({
    data: z.object({
      node: z.object({ comments: connectionOf(PendingCommentNodeSchema), id: z.string() }),
    }),
  })
  .transform(({ data }) => reviewedPageOf(data.node.id, data.node.comments));

const PullRequestStates = {
  CLOSED: GitHubPullRequestState.Closed,
  MERGED: GitHubPullRequestState.Merged,
  OPEN: GitHubPullRequestState.Open,
} as const satisfies Record<string, GitHubPullRequestState>;

const ReviewCommentNodeSchema = z
  .object({
    body: BodySchema,
    databaseId: RequiredDatabaseIdSchema,
    originalCommit: z.object({ oid: ShaSchema }).nullable(),
    originalLine: z.number().int().nullable(),
    path: z.string().nullable(),
    replyTo: z.object({ id: z.string() }).nullable(),
  })
  .transform(({ body, databaseId, originalCommit, originalLine, path, replyTo }) => ({
    body,
    fileLine:
      originalCommit === null || originalLine === null || path === null
        ? null
        : { commitSha: originalCommit.oid, line: originalLine, path },
    id: databaseId,
    isReply: replyTo !== null,
  }));

/**
 * Defines a comment of one of the viewer's reviews, as the client reads it from a page of the
 * review's comments.
 */
export type ViewerReviewCommentNode = z.infer<typeof ReviewCommentNodeSchema>;

const ViewerReviewNodeSchema = z
  .object({
    body: BodySchema,
    comments: connectionOf(ReviewCommentNodeSchema),
    commit: z.object({ oid: z.string() }).nullable(),
    databaseId: RequiredDatabaseIdSchema,
    id: z.string(),
    state: z.nativeEnum(ReviewStateName),
    submittedAt: TimestampSchema.nullable(),
  })
  .transform(({ body, comments, commit, databaseId, id, state, submittedAt }) => ({
    body,
    comments,
    commitSha: commit?.oid ?? null,
    id: databaseId,
    nodeId: id,
    state,
    submittedAt,
  }));

/**
 * Defines one of the viewer's reviews, as the client reads it from a page of a pull request's
 * reviews.
 */
export type ViewerReviewNode = z.infer<typeof ViewerReviewNodeSchema>;

/**
 * Defines the header of a review-state read, as GitHub returns it, reduced to the pull request's
 * own fields and the signed-in viewer's login.
 */
export const ReviewStateHeaderSchema = z
  .object({
    data: z.object({
      repository: z.object({
        pullRequest: z.object({
          author: LoginSchema,
          baseRefOid: ShaSchema,
          headRefOid: ShaSchema,
          isDraft: z.boolean(),
          state: z.enum(['CLOSED', 'MERGED', 'OPEN']),
          updatedAt: LedgerTimestampSchema,
        }),
      }),
      viewer: z.object({ login: z.string() }),
    }),
  })
  .transform(({ data }) => ({
    author: data.repository.pullRequest.author,
    baseSha: data.repository.pullRequest.baseRefOid,
    headSha: data.repository.pullRequest.headRefOid,
    isDraft: data.repository.pullRequest.isDraft,
    state: PullRequestStates[data.repository.pullRequest.state],
    updatedAt: data.repository.pullRequest.updatedAt,
    viewer: data.viewer.login,
  }));

/**
 * Defines one page of a pull request's requested reviewers, as GitHub returns it, reduced to each
 * reviewer's login.
 */
export const ReviewRequestsPageSchema = pullRequestDataOf({
  reviewRequests: connectionOf(
    z
      .object({ requestedReviewer: z.object({ login: z.string().optional() }).nullable() })
      .transform(({ requestedReviewer }) => requestedReviewer?.login ?? null),
  ),
}).transform(({ data }) => data.repository.pullRequest.reviewRequests);

/**
 * Defines one page of the viewer's reviews on a pull request, pending ones included, as GitHub
 * returns it.
 */
export const ViewerReviewsPageSchema = pullRequestDataOf({
  reviews: connectionOf(ViewerReviewNodeSchema),
}).transform(({ data }) => data.repository.pullRequest.reviews);

/**
 * Defines one page of the comments of one of the viewer's reviews, as GitHub returns it.
 */
export const ViewerReviewCommentsPageSchema = z
  .object({
    data: z.object({ node: z.object({ comments: connectionOf(ReviewCommentNodeSchema) }) }),
  })
  .transform(({ data }) => data.node.comments);

const ActivityNodeSchema = z.object({
  author: LoginSchema,
  createdAt: TimestampSchema,
  url: z.string(),
});

const CheckContextNodeSchema = z.union([
  z
    .object({
      __typename: z.literal('CheckRun'),
      checkSuite: z.object({
        workflowRun: z.object({ workflow: z.object({ name: z.string() }) }).nullable(),
      }),
      conclusion: z.string().nullable(),
      name: z.string(),
      startedAt: TimestampSchema.nullable(),
      status: z.string(),
    })
    .transform(
      ({ checkSuite, conclusion, name, startedAt, status }): CheckContextInput => ({
        name,
        result: conclusion ?? status,
        startedAt,
        workflow: checkSuite.workflowRun?.workflow.name ?? null,
      }),
    ),
  z
    .object({
      __typename: z.literal('StatusContext'),
      context: z.string(),
      createdAt: TimestampSchema,
      state: z.string(),
    })
    .transform(
      ({ context, createdAt, state }): CheckContextInput => ({
        name: context,
        result: state,
        startedAt: createdAt,
        workflow: null,
      }),
    ),
]);

/**
 * Defines one page of a commit's check contexts, as GitHub returns it.
 */
export const CommitCheckContextsPageSchema = z
  .object({
    data: z.object({
      repository: z.object({
        object: z.object({
          statusCheckRollup: z.object({ contexts: connectionOf(CheckContextNodeSchema) }),
        }),
      }),
    }),
  })
  .transform(({ data }) => data.repository.object.statusCheckRollup.contexts);

type FirstPageStatus = Omit<PullRequestStatusInput, 'checks'> & {
  readonly checks: GraphqlPage<CheckContextInput> & { readonly commitOid: null | string };
};

export const PullRequestStatusSchema = z
  .object({
    data: z.object({
      repository: z.object({
        pullRequest: z.object({
          baseRefName: z.string(),
          baseRefOid: z.string(),
          comments: z.object({ nodes: z.array(ActivityNodeSchema) }),
          commits: z.object({
            nodes: z.array(
              z.object({
                commit: z.object({
                  oid: z.string(),
                  statusCheckRollup: z
                    .object({ contexts: connectionOf(CheckContextNodeSchema) })
                    .nullable(),
                }),
              }),
            ),
          }),
          headRefName: z.string(),
          headRefOid: z.string(),
          isDraft: z.boolean(),
          latestOpinionatedReviews: z.object({
            nodes: z.array(z.object({ author: LoginSchema, state: z.string() })),
          }),
          mergeable: z.string().pipe(z.nativeEnum(MergeableState).catch(MergeableState.Unknown)),
          number: z.number().int().positive(),
          reviewDecision: z.string().nullable(),
          reviews: z.object({
            nodes: z.array(
              ActivityNodeSchema.extend({
                state: z.string(),
                submittedAt: TimestampSchema.nullable(),
              }),
            ),
          }),
          reviewThreads: z.object({
            nodes: z.array(
              z.object({ comments: z.object({ nodes: z.array(ActivityNodeSchema) }) }),
            ),
          }),
          state: z.string(),
        }),
      }),
      viewer: z.object({ login: z.string() }),
    }),
  })
  .transform(({ data }): FirstPageStatus => {
    const { pullRequest } = data.repository;
    const activity: PullRequestActivityInput[] = [
      ...pullRequest.comments.nodes.map(({ author, createdAt, url }) => ({
        at: createdAt,
        author,
        state: null,
        url,
      })),
      ...pullRequest.reviews.nodes.map(({ author, createdAt, state, submittedAt, url }) => ({
        at: submittedAt ?? createdAt,
        author,
        state,
        url,
      })),
      ...pullRequest.reviewThreads.nodes.flatMap(({ comments }) =>
        comments.nodes.map(({ author, createdAt, url }) => ({
          at: createdAt,
          author,
          state: null,
          url,
        })),
      ),
    ];
    const lastCommit = pullRequest.commits.nodes.at(0)?.commit;
    return {
      activity,
      baseRef: pullRequest.baseRefName,
      baseSha: pullRequest.baseRefOid,
      checks: {
        ...(lastCommit?.statusCheckRollup?.contexts ?? {
          nodes: [],
          pageInfo: { endCursor: null, hasNextPage: false },
        }),
        commitOid: lastCommit?.oid ?? null,
      },
      headRef: pullRequest.headRefName,
      headSha: pullRequest.headRefOid,
      isDraft: pullRequest.isDraft,
      latestReviews: pullRequest.latestOpinionatedReviews.nodes,
      mergeable: pullRequest.mergeable,
      number: pullRequest.number,
      reviewDecision: pullRequest.reviewDecision,
      state: pullRequest.state,
      viewer: data.viewer.login,
    };
  });

export const CiRunsSchema = z.array(
  z.object({
    conclusion: z
      .string()
      .nullable()
      .transform(conclusion => (conclusion === '' ? null : conclusion)),
    headSha: z.string().length(40),
    status: z.string(),
    url: z.string(),
  }),
);

export const CommitsSinceSchema = z
  .object({
    commits: z.array(
      z.object({
        author: z.object({ login: z.string() }).nullable(),
        commit: z.object({ message: z.string() }),
        sha: z.string().length(40),
      }),
    ),
    status: z.string(),
  })
  .transform(({ commits, status }): CommitsSinceInput => {
    if (status !== 'ahead' && status !== 'identical') {
      return { commits: [], isRewritten: true };
    }
    return {
      commits: commits.map(({ author, commit, sha }) => ({
        authorLogin: author?.login ?? null,
        headline: commit.message.split('\n', 1).join(''),
        sha,
      })),
      isRewritten: false,
    };
  });

/**
 * Defines the wait a `retry-after` header states in seconds, as GitHub sends it.
 *
 * The header may instead carry an HTTP date, which the schema does not accept.
 */
export const RetryAfterSecondsSchema = z
  .string()
  .trim()
  .regex(WholeNumberText)
  .transform(seconds => Number(seconds));

/**
 * Defines the rate-limit headers of a response whose rate limit is exhausted, as GitHub sends them,
 * reduced to the epoch second the rate limit resets at.
 *
 * GitHub asks for a wait until the reset only where the remaining count is 0, and states the reset
 * in UTC epoch seconds.
 */
export const ExhaustedRateLimitHeadersSchema = z
  .object({
    [RateLimitRemainingHeader]: z.literal('0'),
    [RateLimitResetHeader]: z.string().regex(WholeNumberText).transform(Number),
  })
  .transform(headers => headers[RateLimitResetHeader]);

/**
 * Defines the body of a response that may name a rate limit in its errors or its message, as GitHub
 * returns it.
 */
export const RateLimitBodySchema = z.object({
  errors: z.array(z.object({ message: z.string() })).optional(),
  message: z.string().optional(),
});

/**
 * Defines the response to an `addPullRequestReviewThread` mutation, as GitHub returns it,
 * reduced to the new thread's id.
 */
export const AddedReviewThreadSchema = z
  .object({
    data: z.object({
      addPullRequestReviewThread: z.object({ thread: z.object({ id: z.string().min(1) }) }),
    }),
  })
  .transform(({ data }) => data.addPullRequestReviewThread.thread.id);

/**
 * Defines a review write's response, as the GitHub REST API returns it, reduced to the review's ids
 * and its state.
 */
export const ReviewResponseSchema = z
  .object({ id: RequiredDatabaseIdSchema, node_id: z.string(), state: z.string() })
  .transform(({ id, node_id, state }): PostedReview => ({ id, nodeId: node_id, state }));

const PlanNumberSchema = z.number().int().positive();

const PlanWireStates = {
  CLOSED: PlanIssueState.Closed,
  MERGED: PlanIssueState.Merged,
  OPEN: PlanIssueState.Open,
} as const satisfies Record<PlanWireState, PlanIssueState>;

const PlanWireStateSchema = z.enum(PlanWireStateNames).transform(state => PlanWireStates[state]);

const PlanMilestoneNodeSchema = z
  .object({ number: PlanNumberSchema, title: z.string() })
  .nullable();

const PlanNumberedNodesSchema = z
  .object({
    nodes: z.array(z.object({ number: PlanNumberSchema })),
    pageInfo: PageInfoSchema.pick({ hasNextPage: true }),
  })
  .transform(({ nodes, pageInfo }) => ({
    hasNextPage: pageInfo.hasNextPage,
    numbers: nodes.map(({ number }) => number),
  }));

const PlanIssueNodeSchema = z
  .object({
    body: z.string(),
    milestone: PlanMilestoneNodeSchema,
    number: PlanNumberSchema,
    state: PlanWireStateSchema,
    stateReason: z.string().nullable(),
    subIssues: PlanNumberedNodesSchema,
    title: z.string(),
  })
  .superRefine(({ number, subIssues }, context) => {
    if (subIssues.hasNextPage) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: `the subIssues list of issue #${number} runs past the one page read`,
      });
    }
  })
  .transform(
    ({ subIssues, ...issue }): PlanIssue => ({
      ...issue,
      kind: PlanIssueKind.Issue,
      subIssues: subIssues.numbers,
    }),
  );

const PlanPullRequestIssueNodeSchema = z
  .strictObject({
    body: z.string(),
    milestone: PlanMilestoneNodeSchema,
    number: PlanNumberSchema,
    state: PlanWireStateSchema,
    title: z.string(),
  })
  .transform(
    (pullRequest): PlanIssue => ({
      ...pullRequest,
      kind: PlanIssueKind.PullRequest,
      stateReason: null,
      subIssues: [],
    }),
  );

const PlanPathNodesSchema = z.object({ path: z.string() }).transform(({ path }) => path);

const EmptyPlanPage = { nodes: [], pageInfo: { endCursor: null, hasNextPage: false } } as const;

/**
 * Defines the response to a read of issues and pull requests by number, as GitHub's GraphQL API
 * returns it, reduced to those that exist.
 */
export const PlanIssuesByNumberSchema = z
  .object({
    data: z.object({
      repository: z.record(
        z.string(),
        z.union([PlanIssueNodeSchema, PlanPullRequestIssueNodeSchema]).nullable(),
      ),
    }),
  })
  .transform(({ data }): readonly PlanIssue[] =>
    Object.values(data.repository).flatMap(issue => (issue === null ? [] : [issue])),
  );

const BlobTextNodeSchema = z
  .object({
    isBinary: z.boolean().nullable(),
    isTruncated: z.boolean(),
    text: z.string().nullable(),
  })
  .transform(({ isBinary, isTruncated, text }) => (isBinary === true || isTruncated ? null : text));

/**
 * Defines the response to a read of blob texts, as GitHub's GraphQL API returns it, reduced to the
 * text of each blob keyed by its query alias, leaving out a blob GitHub reports truncated or
 * binary.
 */
export const BlobTextsSchema = z
  .object({ data: z.object({ repository: z.record(z.string(), BlobTextNodeSchema.nullable()) }) })
  .transform(
    ({ data }): Map<string, string> =>
      new Map(
        Object.entries(data.repository).flatMap(([alias, text]) =>
          text === null ? [] : [[alias, text] as const],
        ),
      ),
  );

const PlanPullRequestNodeSchema = z
  .object({
    baseRefName: z.string(),
    body: z.string(),
    closingIssuesReferences: PlanNumberedNodesSchema,
    files: connectionOf(PlanPathNodesSchema).nullable(),
    headRefName: z.string(),
    isDraft: z.boolean(),
    number: PlanNumberSchema,
    title: z.string(),
  })
  .superRefine(({ closingIssuesReferences, number }, context) => {
    if (closingIssuesReferences.hasNextPage) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          `the closingIssuesReferences list of pull request #${number} runs past the one ` +
          'page read',
      });
    }
  })
  .transform(
    ({ closingIssuesReferences, files, ...pullRequest }): PlanPullRequestNode => ({
      hasMorePaths: files === null || files.pageInfo.hasNextPage,
      pullRequest: {
        ...pullRequest,
        closingIssues: closingIssuesReferences.numbers,
        paths: files === null ? [] : files.nodes,
      },
    }),
  );

/**
 * Defines one page of the repository's open pull requests, as GitHub's GraphQL API returns it.
 */
export const PlanOpenPullRequestsPageSchema = z
  .object({
    data: z.object({
      repository: z.object({ pullRequests: connectionOf(PlanPullRequestNodeSchema) }),
    }),
  })
  .transform(({ data }): GraphqlPage<PlanPullRequestNode> => data.repository.pullRequests);

/**
 * Defines one page of the paths a pull request changes, as GitHub's GraphQL API returns it, empty
 * where GitHub reports no files.
 */
export const PlanPullRequestPathsPageSchema = pullRequestDataOf({
  files: connectionOf(PlanPathNodesSchema).nullable(),
}).transform(({ data }): GraphqlPage<string> => data.repository.pullRequest.files ?? EmptyPlanPage);

/**
 * Defines one page of the paths a pull request changes, with whether it merged, as GitHub's GraphQL
 * API returns it, the paths empty where GitHub reports no files.
 */
export const PlanPullRequestChangesSchema = pullRequestDataOf({
  files: connectionOf(PlanPathNodesSchema).nullable(),
  merged: z.boolean(),
}).transform(
  ({ data }): PlanPullRequestChangesPage => ({
    files: data.repository.pullRequest.files ?? EmptyPlanPage,
    isMerged: data.repository.pullRequest.merged,
  }),
);

/**
 * Defines one page of an issue search, as GitHub's GraphQL API returns it, reduced to its issues.
 */
export const PlanIssueSearchPageSchema = z
  .object({
    data: z.object({
      search: connectionOf(
        z.union([PlanIssueNodeSchema, z.strictObject({}).transform((): null => null)]),
      ),
    }),
  })
  .transform(
    ({ data }): GraphqlPage<PlanIssue> => ({
      nodes: data.search.nodes.flatMap(issue => (issue === null ? [] : [issue])),
      pageInfo: data.search.pageInfo,
    }),
  );

/**
 * Defines one page of a milestone's issues, as GitHub's GraphQL API returns it, empty where the
 * milestone does not exist.
 */
export const PlanMilestoneIssuesPageSchema = z
  .object({
    data: z.object({
      repository: z.object({
        milestone: z.object({ issues: connectionOf(PlanIssueNodeSchema) }).nullable(),
      }),
    }),
  })
  .transform(
    ({ data }): GraphqlPage<PlanIssue> => data.repository.milestone?.issues ?? EmptyPlanPage,
  );

/**
 * Defines the errors of a GraphQL response, as GitHub returns them, where every one reports a
 * number that does not exist.
 *
 * GitHub answers a read naming such a number with the data it found beside a `NOT_FOUND` error,
 * and `gh` then exits non-zero with the response on its standard output.
 */
export const PlanNotFoundErrorsSchema = z.object({
  errors: z.array(z.object({ type: z.literal('NOT_FOUND') })).min(1),
});

/**
 * Defines GitHub's GraphQL answer to a read of a pull request by a number that names an issue, as
 * `gh` prints it.
 *
 * GitHub answers such a read with a `NOT_FOUND` error rather than empty data, so `gh` exits
 * non-zero and prints the response on its standard output.
 */
export const PlanNoPullRequestSchema = z.object({
  data: z.object({ repository: z.object({ pullRequest: z.null() }) }),
  errors: z.tuple([
    z.object({
      path: z.tuple([z.literal('repository'), z.literal('pullRequest')]),
      type: z.literal('NOT_FOUND'),
    }),
  ]),
});

/**
 * Defines a commit, as the fields of one `git log` record give it.
 */
export const PlanCommitFieldsSchema = z
  .tuple([z.string(), z.string(), z.string(), z.string()])
  .transform(([sha, date, subject, body]) => ({ body: body.trim(), date, sha, subject }))
  .pipe(PlanCommitSchema);

/**
 * Defines a branch's pull request, as `gh pr view` prints it.
 *
 * GitHub can add a mergeable state this schema does not know, and such a state reads as unknown
 * rather than losing the whole pull request.
 */
export const BranchPullRequestSchema = z
  .object({
    baseRefName: z.string(),
    isDraft: z.boolean(),
    mergeable: z.nativeEnum(GitHubMergeable).catch(GitHubMergeable.Unknown),
    number: z.number().int().positive(),
    state: z.string(),
  })
  .transform(
    ({ baseRefName, isDraft, mergeable, number, state }): AfterPushPullRequest => ({
      baseRef: baseRefName,
      isDraft,
      isOpen: state === 'OPEN',
      mergeState: PullRequestMergeStatesByGitHubMergeable[mergeable],
      number,
    }),
  );

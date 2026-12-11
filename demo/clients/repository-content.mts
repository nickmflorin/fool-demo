import { z } from 'zod';

export interface RepositoryCoordinates {
  readonly owner: string;
  readonly repo: string;
}

export interface RepositoryNumberOptions extends RepositoryCoordinates {
  readonly number: number;
}

export interface RepositoryRefOptions extends RepositoryCoordinates {
  /**
   * The ref below `refs/`, such as `heads/main` or `tags/seed-base`.
   */
  readonly ref: string;
}

export interface RepositoryRefWriteOptions extends RepositoryRefOptions {
  readonly sha: string;
}

export interface RepositoryComparisonOptions extends RepositoryCoordinates {
  readonly base: string;
  readonly head: string;
}

export interface NewLabelOptions extends RepositoryCoordinates {
  readonly color: string;
  readonly description: string;
  readonly name: string;
}

export interface NewMilestoneOptions extends RepositoryCoordinates {
  readonly description: string;
  readonly title: string;
}

export interface NewIssueOptions extends RepositoryCoordinates {
  readonly body: string;
  readonly labels: readonly string[];
  readonly milestone: number;
  readonly title: string;
}

export interface NewPullRequestOptions extends RepositoryCoordinates {
  readonly base: string;
  readonly body: string;
  readonly head: string;
  readonly title: string;
}

export interface LineComment {
  readonly body: string;
  readonly line: number;
  readonly path: string;
}

export interface NewCommentReviewOptions extends RepositoryNumberOptions {
  readonly body: string;
  readonly comments: readonly LineComment[];
  readonly commitId: string;
}

export interface ReviewReplyOptions extends RepositoryNumberOptions {
  readonly body: string;
  readonly commentId: number;
}

const LabelNamesSchema = z
  .array(z.object({ name: z.string() }))
  .transform(labels => labels.map(({ name }) => name));

export const AccountSchema = z.object({ id: z.number(), login: z.string() });

export type Account = z.infer<typeof AccountSchema>;

export const CollaboratorSchema = z.object({ login: z.string() }).transform(({ login }) => login);

export const LabelSchema = z.object({ name: z.string() }).transform(({ name }) => name);

export const MilestoneSchema = z.object({ number: z.number(), title: z.string() });

export type RepositoryMilestone = z.infer<typeof MilestoneSchema>;

export const IssueSchema = z
  .object({
    labels: LabelNamesSchema,
    number: z.number(),
    pull_request: z.unknown().optional(),
    state: z.enum(['closed', 'open']),
    title: z.string(),
  })
  .transform(({ labels, number, state, title, ...issue }) => ({
    isPullRequest: issue.pull_request !== undefined,
    labels,
    number,
    state,
    title,
  }));

export type RepositoryIssue = z.infer<typeof IssueSchema>;

export const PullRequestSchema = z
  .object({
    base: z.object({ ref: z.string() }),
    head: z.object({ ref: z.string(), sha: z.string() }),
    labels: LabelNamesSchema,
    merged_at: z.string().nullable(),
    number: z.number(),
    state: z.enum(['closed', 'open']),
    title: z.string(),
    user: z.object({ login: z.string() }),
  })
  .transform(({ labels, number, state, title, ...pullRequest }) => ({
    author: pullRequest.user.login,
    baseBranch: pullRequest.base.ref,
    headBranch: pullRequest.head.ref,
    headSha: pullRequest.head.sha,
    isMerged: pullRequest.merged_at !== null,
    labels,
    number,
    state,
    title,
  }));

export type RepositoryPullRequest = z.infer<typeof PullRequestSchema>;

export const BranchSchema = z
  .object({ commit: z.object({ sha: z.string() }), name: z.string() })
  .transform(({ commit, name }) => ({ name, sha: commit.sha }));

export type RepositoryBranch = z.infer<typeof BranchSchema>;

export const RefSchema = z
  .object({ object: z.object({ sha: z.string() }), ref: z.string() })
  .transform(({ object, ref }) => ({ ref, sha: object.sha }));

export type RepositoryRef = z.infer<typeof RefSchema>;

export const ComparisonSchema = z
  .object({
    ahead_by: z.number(),
    behind_by: z.number(),
    commits: z.array(z.object({ commit: z.object({ message: z.string() }), sha: z.string() })),
  })
  .transform(comparison => ({
    aheadBy: comparison.ahead_by,
    behindBy: comparison.behind_by,
    commits: comparison.commits.map(({ commit, sha }) => ({
      sha,
      subject: commit.message.split('\n').at(0) ?? '',
    })),
  }));

export type RepositoryComparison = z.infer<typeof ComparisonSchema>;

export const WorkflowsSchema = z
  .object({ workflows: z.array(z.object({ name: z.string(), path: z.string() })) })
  .transform(({ workflows }) => workflows);

export type RepositoryWorkflow = z.infer<typeof WorkflowsSchema>[number];

export const WorkflowRunsSchema = z
  .object({
    workflow_runs: z.array(
      z.object({
        conclusion: z.string().nullable(),
        created_at: z.string(),
        head_sha: z.string(),
        id: z.number(),
        path: z.string(),
        status: z.string().nullable(),
        updated_at: z.string(),
      }),
    ),
  })
  .transform(listing =>
    listing.workflow_runs.map(({ conclusion, id, path, status, ...run }) => ({
      conclusion,
      createdAt: run.created_at,
      headSha: run.head_sha,
      id,
      path,
      status,
      updatedAt: run.updated_at,
    })),
  );

export type RepositoryWorkflowRun = z.infer<typeof WorkflowRunsSchema>[number];

export const ReviewSchema = z
  .object({
    id: z.number(),
    state: z.string(),
    submitted_at: z.string().nullable().optional(),
    user: z.object({ login: z.string() }),
  })
  .transform(({ id, state, ...review }) => ({
    author: review.user.login,
    id,
    state,
    submittedAt: review.submitted_at ?? null,
  }));

export type RepositoryReview = z.infer<typeof ReviewSchema>;

export const ReviewCommentSchema = z
  .object({
    body: z.string(),
    id: z.number(),
    in_reply_to_id: z.number().optional(),
    path: z.string(),
    pull_request_review_id: z.number().nullable(),
    user: z.object({ login: z.string() }),
  })
  .transform(({ body, id, path, ...comment }) => ({
    author: comment.user.login,
    body,
    id,
    inReplyTo: comment.in_reply_to_id ?? null,
    path,
    reviewId: comment.pull_request_review_id,
  }));

export type RepositoryReviewComment = z.infer<typeof ReviewCommentSchema>;

export const CreatedNumberSchema = z.object({ number: z.number() });

export const CreatedPullRequestSchema = z
  .object({ head: z.object({ sha: z.string() }), number: z.number() })
  .transform(({ head, number }) => ({ headSha: head.sha, number }));

export type CreatedPullRequest = z.infer<typeof CreatedPullRequestSchema>;

export const CreatedIdSchema = z.object({ id: z.number() });

export const AnyResponseSchema = z.unknown();

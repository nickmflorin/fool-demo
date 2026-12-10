import { GitHubTool } from '../github-tools.mts';

import { ReviewClaimCommentBody } from './review-procedure-events.mts';

/**
 * Defines the kinds of write a session makes on a pull request.
 */
export const ReviewWriteClass = Object.freeze({
  Comment: 'comment',
  CommentDelete: 'comment-delete',
  Edit: 'edit',
  Maintenance: 'maintenance',
  Reply: 'reply',
  Review: 'review',
  ReviewComment: 'review-comment',
} as const);

export type ReviewWriteClass = (typeof ReviewWriteClass)[keyof typeof ReviewWriteClass];

/**
 * Defines the methods of the GitHub MCP server's `pull_request_review_write` tool that write to a
 * pull request.
 *
 * The values are the server's own method names, so they keep its snake-case spelling.
 */
export const ReviewWriteMethod = Object.freeze({
  Create: 'create',
  DeletePending: 'delete_pending',
  ResolveThread: 'resolve_thread',
  SubmitPending: 'submit_pending',
  UnresolveThread: 'unresolve_thread',
} as const);

export type ReviewWriteMethod = (typeof ReviewWriteMethod)[keyof typeof ReviewWriteMethod];

/**
 * Defines the class of write each GitHub tool that writes to a pull request makes, keyed by method
 * where the tool takes one.
 *
 * Of the GitHub MCP server's tools, only `pull_request_review_write` takes a method, so every other
 * tool's entry is a class rather than a record per method.
 */
export const ReviewWriteTools = {
  [GitHubTool.AddCommentToPendingReview]: ReviewWriteClass.ReviewComment,
  [GitHubTool.AddIssueComment]: ReviewWriteClass.Comment,
  [GitHubTool.AddReplyToPullRequestComment]: ReviewWriteClass.Reply,
  [GitHubTool.PullRequestReviewWrite]: {
    [ReviewWriteMethod.Create]: ReviewWriteClass.Review,
    [ReviewWriteMethod.DeletePending]: ReviewWriteClass.Maintenance,
    [ReviewWriteMethod.ResolveThread]: ReviewWriteClass.Maintenance,
    [ReviewWriteMethod.SubmitPending]: ReviewWriteClass.Review,
    [ReviewWriteMethod.UnresolveThread]: ReviewWriteClass.Maintenance,
  },
  [GitHubTool.UpdateIssueComment]: ReviewWriteClass.Edit,
} as const satisfies {
  readonly [GitHubTool.AddCommentToPendingReview]: ReviewWriteClass;
  readonly [GitHubTool.AddIssueComment]: ReviewWriteClass;
  readonly [GitHubTool.AddReplyToPullRequestComment]: ReviewWriteClass;
  readonly [GitHubTool.PullRequestReviewWrite]: Record<ReviewWriteMethod, ReviewWriteClass>;
  readonly [GitHubTool.UpdateIssueComment]: ReviewWriteClass;
};

/**
 * Defines a GitHub tool that writes to a pull request.
 */
export type ReviewWriteTool = keyof typeof ReviewWriteTools;

/**
 * Defines what a write on a pull request is aimed at.
 *
 * GitHub numbers issue comments and review comments in separate, overlapping id ranges, so a
 * numeric id alone does not say which comment it names. A GraphQL mutation names the comment or the
 * review it acts on only by a global node id.
 */
export const ReviewWriteTargetKind = Object.freeze({
  Anchor: 'anchor',
  Comment: 'comment',
  IssueComment: 'issue-comment',
  Node: 'node',
  None: 'none',
  Review: 'review',
  Thread: 'thread',
} as const);

export type ReviewWriteTargetKind =
  (typeof ReviewWriteTargetKind)[keyof typeof ReviewWriteTargetKind];

/**
 * Defines the parts of a write that a call can fail to name.
 */
export const ReviewWriteGap = Object.freeze({
  Body: 'body',
  Event: 'event',
  PullRequest: 'pull-request',
  Repository: 'repository',
  Target: 'target',
} as const);

export type ReviewWriteGap = (typeof ReviewWriteGap)[keyof typeof ReviewWriteGap];

/**
 * Defines the side of the diff a review comment is anchored to where the call names none.
 *
 * GitHub anchors a comment that gives no side to that side itself.
 */
export const DefaultReviewCommentSide = 'RIGHT';

/**
 * Defines the HTTP methods a write sends to the GitHub API.
 */
export const WriteMethod = Object.freeze({
  Delete: 'DELETE',
  Patch: 'PATCH',
  Post: 'POST',
  Put: 'PUT',
} as const);

export type WriteMethod = (typeof WriteMethod)[keyof typeof WriteMethod];

/**
 * Defines what a write through a GitHub REST endpoint is aimed at.
 *
 * A REST endpoint never names a global node id, so a node is not among the targets.
 */
export type ReviewWriteEndpointTargetKind = Exclude<
  ReviewWriteTargetKind,
  typeof ReviewWriteTargetKind.Node | typeof ReviewWriteTargetKind.Thread
>;

/**
 * Defines one endpoint's entry in {@link ReviewWriteEndpoints}.
 */
export interface ReviewWriteEndpointEntry {
  readonly method: WriteMethod;
  readonly pattern: RegExp;
  readonly targetKind: ReviewWriteEndpointTargetKind;
  readonly writeClass: ReviewWriteClass;
}

/**
 * Defines the GitHub REST endpoints that write to a pull request.
 */
export const ReviewWriteEndpoint = Object.freeze({
  IssueComment: 'issue-comment',
  IssueCommentDelete: 'issue-comment-delete',
  IssueCommentEdit: 'issue-comment-edit',
  IssueCommentReaction: 'issue-comment-reaction',
  IssueReaction: 'issue-reaction',
  PullComment: 'pull-comment',
  PullCommentDelete: 'pull-comment-delete',
  PullCommentEdit: 'pull-comment-edit',
  PullCommentReaction: 'pull-comment-reaction',
  PullCommentReply: 'pull-comment-reply',
  ReviewCreate: 'review-create',
  ReviewEdit: 'review-edit',
  ReviewSubmit: 'review-submit',
} as const);

export type ReviewWriteEndpoint = (typeof ReviewWriteEndpoint)[keyof typeof ReviewWriteEndpoint];

const EndpointRepository = String.raw`^repos\/(?:\$[^/]*|(?<owner>[^/]+)\/(?<repo>[^/]+))\/`;

const endpointPattern = (suffix: string): RegExp =>
  new RegExp(String.raw`${EndpointRepository}${suffix}\/?$`);

/**
 * Defines the REST endpoints that the GitHub client writes through a route template.
 */
export type ReviewWriteRouteEndpoint =
  | typeof ReviewWriteEndpoint.IssueComment
  | typeof ReviewWriteEndpoint.IssueCommentEdit
  | typeof ReviewWriteEndpoint.PullCommentEdit
  | typeof ReviewWriteEndpoint.PullCommentReply
  | typeof ReviewWriteEndpoint.ReviewEdit;

/**
 * Defines the path template of each write route, under `repos/{owner}/{repo}/`, with each named
 * part in braces.
 */
export const ReviewWriteRoutes = Object.freeze({
  [ReviewWriteEndpoint.IssueComment]: 'issues/{number}/comments',
  [ReviewWriteEndpoint.IssueCommentEdit]: 'issues/comments/{id}',
  [ReviewWriteEndpoint.PullCommentEdit]: 'pulls/comments/{id}',
  [ReviewWriteEndpoint.PullCommentReply]: 'pulls/{number}/comments/{id}/replies',
  [ReviewWriteEndpoint.ReviewEdit]: 'pulls/{number}/reviews/{id}',
} as const satisfies Record<ReviewWriteRouteEndpoint, string>);

type RoutePartsIn<Template extends string> =
  Template extends `${string}{${infer Part}}${infer Rest}` ? Part | RoutePartsIn<Rest> : never;

/**
 * Defines the named parts a write route's path template takes, each a number.
 */
export type ReviewWriteRouteParts<Endpoint extends ReviewWriteRouteEndpoint> = Readonly<
  Record<RoutePartsIn<(typeof ReviewWriteRoutes)[Endpoint]>, number>
>;

const RoutePartPlaceholder = /\{(\w+)\}/g;

const routePattern = (endpoint: ReviewWriteRouteEndpoint): RegExp =>
  endpointPattern(
    ReviewWriteRoutes[endpoint]
      .replaceAll('/', String.raw`\/`)
      .replaceAll(RoutePartPlaceholder, '(?<$1>[^/]+)'),
  );

/**
 * Defines how each GitHub REST endpoint that writes to a pull request is recognized and classed.
 *
 * The delete and reaction routes are listed once per comment kind, because issue comments and
 * review comments have overlapping id ranges. A delete of a comment is classed apart from the other
 * maintenance writes.
 *
 * The pattern of each write route derives from its template in {@link ReviewWriteRoutes}.
 */
export const ReviewWriteEndpoints = Object.freeze({
  [ReviewWriteEndpoint.IssueComment]: {
    method: WriteMethod.Post,
    pattern: routePattern(ReviewWriteEndpoint.IssueComment),
    targetKind: ReviewWriteTargetKind.None,
    writeClass: ReviewWriteClass.Comment,
  },
  [ReviewWriteEndpoint.IssueCommentDelete]: {
    method: WriteMethod.Delete,
    pattern: endpointPattern(String.raw`issues\/comments\/(?<id>[^/]+)`),
    targetKind: ReviewWriteTargetKind.IssueComment,
    writeClass: ReviewWriteClass.CommentDelete,
  },
  [ReviewWriteEndpoint.IssueCommentEdit]: {
    method: WriteMethod.Patch,
    pattern: routePattern(ReviewWriteEndpoint.IssueCommentEdit),
    targetKind: ReviewWriteTargetKind.IssueComment,
    writeClass: ReviewWriteClass.Edit,
  },
  [ReviewWriteEndpoint.IssueCommentReaction]: {
    method: WriteMethod.Post,
    pattern: endpointPattern(String.raw`issues\/comments\/(?<id>[^/]+)\/reactions`),
    targetKind: ReviewWriteTargetKind.IssueComment,
    writeClass: ReviewWriteClass.Maintenance,
  },
  [ReviewWriteEndpoint.IssueReaction]: {
    method: WriteMethod.Post,
    pattern: endpointPattern(String.raw`issues\/(?<number>[^/]+)\/reactions`),
    targetKind: ReviewWriteTargetKind.None,
    writeClass: ReviewWriteClass.Maintenance,
  },
  [ReviewWriteEndpoint.PullComment]: {
    method: WriteMethod.Post,
    pattern: endpointPattern(String.raw`pulls\/(?<number>[^/]+)\/comments`),
    targetKind: ReviewWriteTargetKind.Anchor,
    writeClass: ReviewWriteClass.ReviewComment,
  },
  [ReviewWriteEndpoint.PullCommentDelete]: {
    method: WriteMethod.Delete,
    pattern: endpointPattern(String.raw`pulls\/comments\/(?<id>[^/]+)`),
    targetKind: ReviewWriteTargetKind.Comment,
    writeClass: ReviewWriteClass.CommentDelete,
  },
  [ReviewWriteEndpoint.PullCommentEdit]: {
    method: WriteMethod.Patch,
    pattern: routePattern(ReviewWriteEndpoint.PullCommentEdit),
    targetKind: ReviewWriteTargetKind.Comment,
    writeClass: ReviewWriteClass.Edit,
  },
  [ReviewWriteEndpoint.PullCommentReaction]: {
    method: WriteMethod.Post,
    pattern: endpointPattern(String.raw`pulls\/comments\/(?<id>[^/]+)\/reactions`),
    targetKind: ReviewWriteTargetKind.Comment,
    writeClass: ReviewWriteClass.Maintenance,
  },
  [ReviewWriteEndpoint.PullCommentReply]: {
    method: WriteMethod.Post,
    pattern: routePattern(ReviewWriteEndpoint.PullCommentReply),
    targetKind: ReviewWriteTargetKind.Comment,
    writeClass: ReviewWriteClass.Reply,
  },
  [ReviewWriteEndpoint.ReviewCreate]: {
    method: WriteMethod.Post,
    pattern: endpointPattern(String.raw`pulls\/(?<number>[^/]+)\/reviews`),
    targetKind: ReviewWriteTargetKind.Review,
    writeClass: ReviewWriteClass.Review,
  },
  [ReviewWriteEndpoint.ReviewEdit]: {
    method: WriteMethod.Put,
    pattern: routePattern(ReviewWriteEndpoint.ReviewEdit),
    targetKind: ReviewWriteTargetKind.Review,
    writeClass: ReviewWriteClass.Edit,
  },
  [ReviewWriteEndpoint.ReviewSubmit]: {
    method: WriteMethod.Post,
    pattern: endpointPattern(String.raw`pulls\/(?<number>[^/]+)\/reviews\/(?<id>[^/]+)\/events`),
    targetKind: ReviewWriteTargetKind.Review,
    writeClass: ReviewWriteClass.Review,
  },
} satisfies Record<ReviewWriteEndpoint, ReviewWriteEndpointEntry>);

/**
 * Defines what a GitHub GraphQL mutation that writes to a pull request is aimed at.
 *
 * GitHub's thread mutations and edit mutations name their id argument differently from one another,
 * so a thread or node target carries the name of the argument that holds it. A review target
 * carries one only where its mutation names an existing review, as a submit does.
 */
export type ReviewWriteMutationTarget =
  | {
      /**
       * The name of the argument that holds the target's global node id.
       *
       * A GraphQL review id shares no id space with the numeric id REST gives the same review, so a
       * delete targets the review's node, and a submit targets it or, naming none, the viewer's
       * pending review on the pull request.
       */
      readonly argument: string;
      readonly kind: typeof ReviewWriteTargetKind.Node | typeof ReviewWriteTargetKind.Review;
      readonly reviewArgument?: never;
    }
  | {
      readonly argument: string;
      readonly kind: typeof ReviewWriteTargetKind.Thread;
      /**
       * The name of the argument that holds the review a reply joins, where the mutation names one.
       */
      readonly reviewArgument?: string;
    }
  | {
      readonly argument?: never;
      readonly kind: Exclude<
        ReviewWriteTargetKind,
        | typeof ReviewWriteTargetKind.Anchor
        | typeof ReviewWriteTargetKind.Comment
        | typeof ReviewWriteTargetKind.IssueComment
        | typeof ReviewWriteTargetKind.Node
        | typeof ReviewWriteTargetKind.Thread
      >;
      readonly reviewArgument?: never;
    }
  | {
      readonly argument?: never;
      readonly kind: typeof ReviewWriteTargetKind.Anchor;
      /**
       * The name of the argument that holds the review a new thread joins, where the mutation names
       * one.
       */
      readonly reviewArgument?: string;
    };

/**
 * Defines the argument through which a GitHub GraphQL mutation names its pull request.
 *
 * GitHub's schema names it under a different argument on different mutations (`subjectId` on
 * `addComment`), and only some mutations require it.
 */
export interface ReviewWriteMutationPullRequest {
  readonly argument: string;
  readonly isRequired: boolean;
}

/**
 * Defines one mutation's entry in {@link ReviewWriteMutations}.
 */
export interface ReviewWriteMutationEntry {
  readonly pullRequest: null | ReviewWriteMutationPullRequest;
  readonly target: ReviewWriteMutationTarget;
  readonly writeClass: ReviewWriteClass;
}

/**
 * Defines the GitHub GraphQL mutations that write to a pull request.
 */
export const ReviewWriteMutation = Object.freeze({
  AddComment: 'addComment',
  AddPullRequestReview: 'addPullRequestReview',
  AddPullRequestReviewThread: 'addPullRequestReviewThread',
  AddPullRequestReviewThreadReply: 'addPullRequestReviewThreadReply',
  DeletePullRequestReview: 'deletePullRequestReview',
  DeletePullRequestReviewComment: 'deletePullRequestReviewComment',
  ResolveReviewThread: 'resolveReviewThread',
  SubmitPullRequestReview: 'submitPullRequestReview',
  UnresolveReviewThread: 'unresolveReviewThread',
  UpdateIssueComment: 'updateIssueComment',
  UpdatePullRequestReview: 'updatePullRequestReview',
  UpdatePullRequestReviewComment: 'updatePullRequestReviewComment',
} as const);

export type ReviewWriteMutation = (typeof ReviewWriteMutation)[keyof typeof ReviewWriteMutation];

/**
 * Defines the pull request argument, the target and the write class of each GitHub GraphQL mutation
 * that writes to a pull request.
 */
export const ReviewWriteMutations = Object.freeze({
  [ReviewWriteMutation.AddComment]: {
    pullRequest: { argument: 'subjectId', isRequired: true },
    target: { kind: ReviewWriteTargetKind.None },
    writeClass: ReviewWriteClass.Comment,
  },
  [ReviewWriteMutation.AddPullRequestReview]: {
    pullRequest: { argument: 'pullRequestId', isRequired: true },
    target: { kind: ReviewWriteTargetKind.Review },
    writeClass: ReviewWriteClass.Review,
  },
  [ReviewWriteMutation.AddPullRequestReviewThread]: {
    pullRequest: { argument: 'pullRequestId', isRequired: false },
    target: { kind: ReviewWriteTargetKind.Anchor, reviewArgument: 'pullRequestReviewId' },
    writeClass: ReviewWriteClass.ReviewComment,
  },
  [ReviewWriteMutation.AddPullRequestReviewThreadReply]: {
    pullRequest: null,
    target: {
      argument: 'pullRequestReviewThreadId',
      kind: ReviewWriteTargetKind.Thread,
      reviewArgument: 'pullRequestReviewId',
    },
    writeClass: ReviewWriteClass.Reply,
  },
  [ReviewWriteMutation.DeletePullRequestReview]: {
    pullRequest: null,
    target: { argument: 'pullRequestReviewId', kind: ReviewWriteTargetKind.Node },
    writeClass: ReviewWriteClass.Maintenance,
  },
  [ReviewWriteMutation.DeletePullRequestReviewComment]: {
    pullRequest: null,
    target: { argument: 'id', kind: ReviewWriteTargetKind.Node },
    writeClass: ReviewWriteClass.Maintenance,
  },
  [ReviewWriteMutation.ResolveReviewThread]: {
    pullRequest: null,
    target: { argument: 'threadId', kind: ReviewWriteTargetKind.Thread },
    writeClass: ReviewWriteClass.Maintenance,
  },
  [ReviewWriteMutation.SubmitPullRequestReview]: {
    pullRequest: { argument: 'pullRequestId', isRequired: false },
    target: { argument: 'pullRequestReviewId', kind: ReviewWriteTargetKind.Review },
    writeClass: ReviewWriteClass.Review,
  },
  [ReviewWriteMutation.UnresolveReviewThread]: {
    pullRequest: null,
    target: { argument: 'threadId', kind: ReviewWriteTargetKind.Thread },
    writeClass: ReviewWriteClass.Maintenance,
  },
  [ReviewWriteMutation.UpdateIssueComment]: {
    pullRequest: null,
    target: { argument: 'id', kind: ReviewWriteTargetKind.Node },
    writeClass: ReviewWriteClass.Edit,
  },
  [ReviewWriteMutation.UpdatePullRequestReview]: {
    pullRequest: null,
    target: { argument: 'pullRequestReviewId', kind: ReviewWriteTargetKind.Node },
    writeClass: ReviewWriteClass.Edit,
  },
  [ReviewWriteMutation.UpdatePullRequestReviewComment]: {
    pullRequest: null,
    target: { argument: 'pullRequestReviewCommentId', kind: ReviewWriteTargetKind.Node },
    writeClass: ReviewWriteClass.Edit,
  },
} satisfies Record<ReviewWriteMutation, ReviewWriteMutationEntry>);

/**
 * Defines the GitHub CLI's `gh pr` subcommands that write to a pull request.
 */
export const ReviewWriteGhSubcommand = Object.freeze({
  Comment: 'comment',
  Review: 'review',
} as const);

export type ReviewWriteGhSubcommand =
  (typeof ReviewWriteGhSubcommand)[keyof typeof ReviewWriteGhSubcommand];

/**
 * Defines the write class each `gh pr` subcommand that writes to a pull request makes.
 */
export const ReviewWriteGhSubcommands = Object.freeze({
  [ReviewWriteGhSubcommand.Comment]: ReviewWriteClass.Comment,
  [ReviewWriteGhSubcommand.Review]: ReviewWriteClass.Review,
} as const satisfies Record<ReviewWriteGhSubcommand, ReviewWriteClass>);

/**
 * Defines the flags that turn a `gh pr comment` call from a new comment into another kind of write.
 */
export const ReviewWriteGhCommentFlag = Object.freeze({
  DeleteLast: '--delete-last',
  EditLast: '--edit-last',
} as const);

export type ReviewWriteGhCommentFlag =
  (typeof ReviewWriteGhCommentFlag)[keyof typeof ReviewWriteGhCommentFlag];

/**
 * Defines the write class each {@link ReviewWriteGhCommentFlag} gives a `gh pr comment` call.
 */
export const ReviewWriteGhCommentFlags = Object.freeze({
  [ReviewWriteGhCommentFlag.DeleteLast]: ReviewWriteClass.Maintenance,
  [ReviewWriteGhCommentFlag.EditLast]: ReviewWriteClass.Edit,
} as const satisfies Record<ReviewWriteGhCommentFlag, ReviewWriteClass>);

const CommandOpenings: readonly string[] = Object.freeze([
  ReviewClaimCommentBody,
  '/remove-me',
  '/ready-to-re-review',
  String.raw`@claude\s+review`,
]);

/**
 * Defines the comment bodies that open on a command, whatever text follows it.
 *
 * Tooling on the GitHub side acts on each of these commands when a comment opening on it is posted.
 */
export const CommandCommentPatterns: readonly RegExp[] = Object.freeze(
  CommandOpenings.map(opening => new RegExp(String.raw`^${opening}(?:\s[\s\S]*)?$`)),
);

/**
 * Defines the comment bodies that hold a command and nothing else.
 *
 * A person can write feedback below a command in the same comment, so only a body holding the
 * command alone is known to carry no feedback.
 */
export const BareCommandCommentPatterns: readonly RegExp[] = Object.freeze(
  CommandOpenings.map(opening => new RegExp(`^${opening}$`)),
);

/**
 * Defines which write classes a review skill's holding capture can refuse.
 *
 * Only a review and a review comment post review content, so by product decision a capture holds
 * those two classes alone.
 */
export const ReviewGatedClasses = Object.freeze({
  [ReviewWriteClass.Comment]: false,
  [ReviewWriteClass.CommentDelete]: false,
  [ReviewWriteClass.Edit]: false,
  [ReviewWriteClass.Maintenance]: false,
  [ReviewWriteClass.Reply]: false,
  [ReviewWriteClass.Review]: true,
  [ReviewWriteClass.ReviewComment]: true,
} as const satisfies Record<ReviewWriteClass, boolean>);

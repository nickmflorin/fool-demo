import { field, stringField } from '@tooling/lib/claude-hooks';

import type { ReviewWriteTool } from '../../../../config/pull-requests/review-write-classes.mts';
import type { WriteTarget } from '../../reviews/types.mts';
import type { ReviewWriteCallData } from '../review-write-call.mts';
import type { PullRequestSelection } from './shared.mts';

import { GitHubTool } from '../../../../config/github-tools.mts';
import {
  ReviewWriteClass,
  ReviewWriteGap,
  ReviewWriteMethod,
  ReviewWriteTools,
} from '../../../../config/pull-requests/review-write-classes.mts';

import {
  anchorTargetOf,
  commentTargetOf,
  expectedTargetGapsOf,
  integerOf,
  issueCommentTargetOf,
  NoTarget,
  PendingReviewTarget,
  threadTargetOf,
} from './shared.mts';

const nullableStringField = (holder: unknown, key: string): null | string =>
  stringField(holder, key) ?? null;

const toolRepositoryGapsOf = (toolInput: unknown) =>
  stringField(toolInput, 'owner') === undefined || stringField(toolInput, 'repo') === undefined
    ? [ReviewWriteGap.Repository]
    : [];

const toolSelectionOf = (toolInput: unknown): PullRequestSelection => {
  const pullRequest = integerOf(field(toolInput, 'pullNumber'));
  return {
    gaps: [
      ...toolRepositoryGapsOf(toolInput),
      ...(pullRequest === null ? [ReviewWriteGap.PullRequest] : []),
    ],
    numberMayBeIssue: false,
    owner: nullableStringField(toolInput, 'owner'),
    pullRequest,
    pullRequestNodeId: null,
    repo: nullableStringField(toolInput, 'repo'),
  };
};

const targetedCallOf = (
  selection: PullRequestSelection,
  call: Omit<ReviewWriteCallData, keyof PullRequestSelection>,
): ReviewWriteCallData => ({
  ...selection,
  ...call,
  gaps: [...selection.gaps, ...expectedTargetGapsOf(call.target)],
});

const toolThreadTargetOf = (toolInput: unknown): WriteTarget =>
  threadTargetOf(nullableStringField(toolInput, 'threadId'));

const ReviewWriteMethodTargets: Readonly<
  Record<ReviewWriteMethod, (toolInput: unknown) => WriteTarget>
> = Object.freeze({
  [ReviewWriteMethod.Create]: () => PendingReviewTarget,
  [ReviewWriteMethod.DeletePending]: () => PendingReviewTarget,
  [ReviewWriteMethod.ResolveThread]: toolThreadTargetOf,
  [ReviewWriteMethod.SubmitPending]: () => PendingReviewTarget,
  [ReviewWriteMethod.UnresolveThread]: toolThreadTargetOf,
});

const isReviewWriteMethod = (method: string): method is ReviewWriteMethod =>
  Object.hasOwn(ReviewWriteMethodTargets, method);

const pullRequestReviewWriteCallsOf = (toolInput: unknown): ReviewWriteCallData[] => {
  const method = stringField(toolInput, 'method') ?? '';
  if (!isReviewWriteMethod(method)) {
    return [];
  }
  return [
    targetedCallOf(toolSelectionOf(toolInput), {
      body: nullableStringField(toolInput, 'body'),
      event: nullableStringField(toolInput, 'event'),
      target: ReviewWriteMethodTargets[method](toolInput),
      writeClass: ReviewWriteTools[GitHubTool.PullRequestReviewWrite][method],
    }),
  ];
};

const toolAnchorRangeOf = (toolInput: unknown) => {
  const startLine = integerOf(field(toolInput, 'startLine'));
  const startSide = stringField(toolInput, 'startSide');
  const subjectType = stringField(toolInput, 'subjectType');
  return {
    ...(startLine === null ? {} : { startLine }),
    ...(startSide === undefined ? {} : { startSide }),
    ...(subjectType === undefined ? {} : { subjectType }),
  };
};

const pendingCommentCallsOf = (toolInput: unknown): ReviewWriteCallData[] => [
  targetedCallOf(toolSelectionOf(toolInput), {
    body: nullableStringField(toolInput, 'body'),
    event: null,
    target: anchorTargetOf({
      ...toolAnchorRangeOf(toolInput),
      line: integerOf(field(toolInput, 'line')),
      path: nullableStringField(toolInput, 'path'),
      side: nullableStringField(toolInput, 'side'),
    }),
    writeClass: ReviewWriteTools[GitHubTool.AddCommentToPendingReview],
  }),
];

const replyCallsOf = (toolInput: unknown): ReviewWriteCallData[] => {
  const body = nullableStringField(toolInput, 'body');
  return [
    targetedCallOf(toolSelectionOf(toolInput), {
      body,
      event: null,
      target: commentTargetOf(integerOf(field(toolInput, 'commentId'))),
      writeClass:
        body === null || body === ''
          ? ReviewWriteClass.Maintenance
          : ReviewWriteTools[GitHubTool.AddReplyToPullRequestComment],
    }),
  ];
};

const issueCommentCallsOf = (toolInput: unknown): ReviewWriteCallData[] => {
  const pullRequest = integerOf(field(toolInput, 'issue_number'));
  return [
    {
      body: nullableStringField(toolInput, 'body'),
      event: null,
      gaps: [
        ...toolRepositoryGapsOf(toolInput),
        ...(pullRequest === null ? [ReviewWriteGap.PullRequest] : []),
      ],
      numberMayBeIssue: true,
      owner: nullableStringField(toolInput, 'owner'),
      pullRequest,
      pullRequestNodeId: null,
      repo: nullableStringField(toolInput, 'repo'),
      target: NoTarget,
      writeClass: ReviewWriteTools[GitHubTool.AddIssueComment],
    },
  ];
};

const issueCommentEditCallsOf = (toolInput: unknown): ReviewWriteCallData[] => {
  const target = issueCommentTargetOf(integerOf(field(toolInput, 'comment_id')));
  return [
    {
      body: nullableStringField(toolInput, 'body'),
      event: null,
      gaps: [...toolRepositoryGapsOf(toolInput), ...expectedTargetGapsOf(target)],
      numberMayBeIssue: false,
      owner: nullableStringField(toolInput, 'owner'),
      pullRequest: null,
      pullRequestNodeId: null,
      repo: nullableStringField(toolInput, 'repo'),
      target,
      writeClass: ReviewWriteTools[GitHubTool.UpdateIssueComment],
    },
  ];
};

export const ReviewWriteToolReaders: Readonly<
  Record<ReviewWriteTool, (toolInput: unknown) => ReviewWriteCallData[]>
> = Object.freeze({
  [GitHubTool.AddCommentToPendingReview]: pendingCommentCallsOf,
  [GitHubTool.AddIssueComment]: issueCommentCallsOf,
  [GitHubTool.AddReplyToPullRequestComment]: replyCallsOf,
  [GitHubTool.PullRequestReviewWrite]: pullRequestReviewWriteCallsOf,
  [GitHubTool.UpdateIssueComment]: issueCommentEditCallsOf,
});

export const isReviewWriteTool = (toolName: string): toolName is ReviewWriteTool =>
  Object.hasOwn(ReviewWriteToolReaders, toolName);

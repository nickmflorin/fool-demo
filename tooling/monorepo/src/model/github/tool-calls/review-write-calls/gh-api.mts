import type {
  ReviewWriteEndpointTargetKind,
  ReviewWriteMutation,
  ReviewWriteMutationPullRequest,
  ReviewWriteMutationTarget,
} from '../../../../config/pull-requests/review-write-classes.mts';
import type { WriteTarget } from '../../reviews/types.mts';
import type { GraphQlArgument } from '../graphql.mts';
import type { GitHubApiRequest } from '../request.mts';
import type { ReviewWriteCallData } from '../review-write-call.mts';
import type { AnchorRangeArguments, AnchorRangeRead, OptionalRead, TargetRead } from './types.mts';

import {
  ReviewWriteClass,
  ReviewWriteEndpoint,
  ReviewWriteEndpoints,
  ReviewWriteGap,
  ReviewWriteMutations,
  ReviewWriteTargetKind,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { GraphQlEndpoint } from '../constants.mts';

import { PendingReviewRead, UnnamedRead, UnreadRead } from './constants.mts';
import {
  anchorTargetOf,
  commentTargetOf,
  expectedTargetGapsOf,
  groupOf,
  integerOf,
  issueCommentTargetOf,
  isUnresolvedVariable,
  nodeTargetOf,
  NoTarget,
  resolvedOf,
  segmentOf,
  threadTargetOf,
} from './shared.mts';

interface ClassedTarget {
  readonly gaps: readonly ReviewWriteGap[];
  readonly target: WriteTarget;
  readonly writeClass: ReviewWriteClass;
}

interface EndpointMatch {
  readonly gaps: readonly ReviewWriteGap[];
  readonly id: null | number;
  readonly owner: null | string;
  readonly pullRequest: null | number;
  readonly repo: null | string;
}

interface EndpointRead {
  readonly match: EndpointMatch;
  readonly request: GitHubApiRequest;
  readonly writeClass: ReviewWriteClass;
}

const reviewTargetOf = (id: null | number): WriteTarget => ({
  id,
  kind: ReviewWriteTargetKind.Review,
});

const restBodyOf = (request: GitHubApiRequest): null | string =>
  request.bodyIsKnown ? (request.fields.get('body') ?? null) : null;

const bodyGapsOf = (request: GitHubApiRequest) =>
  request.bodyIsKnown ? [] : [ReviewWriteGap.Body];

const eventGapsOf = (event: null | string) =>
  isUnresolvedVariable(event) ? [ReviewWriteGap.Event] : [];

const restArgumentOf = (request: GitHubApiRequest, name: string): GraphQlArgument | null => {
  const value = request.fields.get(name);
  return value === undefined ? null : { isUnresolvedReference: isUnresolvedVariable(value), value };
};

const optionalTextOf = (argument: GraphQlArgument | null): OptionalRead<string> => {
  if (argument === null) {
    return UnnamedRead;
  }
  return argument.isUnresolvedReference || argument.value === ''
    ? UnreadRead
    : { gaps: [], value: argument.value };
};

const optionalLineOf = (argument: GraphQlArgument | null): OptionalRead<number> => {
  const { gaps, value } = optionalTextOf(argument);
  if (value === undefined) {
    return { gaps, value };
  }
  const line = integerOf(value);
  return line === null ? UnreadRead : { gaps, value: line };
};

const anchorRangeReadOf = (range: AnchorRangeArguments): AnchorRangeRead => {
  const startLine = optionalLineOf(range.startLine);
  const startSide = optionalTextOf(range.startSide);
  const subjectType = optionalTextOf(range.subjectType);
  return {
    fields: {
      ...(startLine.value === undefined ? {} : { startLine: startLine.value }),
      ...(startSide.value === undefined ? {} : { startSide: startSide.value }),
      ...(subjectType.value === undefined ? {} : { subjectType: subjectType.value }),
    },
    gaps: [...startLine.gaps, ...startSide.gaps, ...subjectType.gaps],
  };
};

const restAnchorClassOf = ({ request, writeClass }: EndpointRead): ClassedTarget => {
  const inReplyTo = integerOf(request.fields.get('in_reply_to'));
  if (inReplyTo !== null) {
    return { gaps: [], target: commentTargetOf(inReplyTo), writeClass: ReviewWriteClass.Reply };
  }
  const range = anchorRangeReadOf({
    startLine: restArgumentOf(request, 'start_line'),
    startSide: restArgumentOf(request, 'start_side'),
    subjectType: restArgumentOf(request, 'subject_type'),
  });
  const target = anchorTargetOf({
    ...range.fields,
    line: integerOf(request.fields.get('line')),
    path: request.fields.get('path') ?? null,
    side: request.fields.get('side') ?? null,
  });
  return { gaps: [...expectedTargetGapsOf(target), ...range.gaps], target, writeClass };
};

const EndpointNumbersMayBeIssues = Object.freeze({
  [ReviewWriteEndpoint.IssueComment]: true,
  [ReviewWriteEndpoint.IssueCommentDelete]: false,
  [ReviewWriteEndpoint.IssueCommentEdit]: false,
  [ReviewWriteEndpoint.IssueCommentReaction]: true,
  [ReviewWriteEndpoint.IssueReaction]: true,
  [ReviewWriteEndpoint.PullComment]: false,
  [ReviewWriteEndpoint.PullCommentDelete]: false,
  [ReviewWriteEndpoint.PullCommentEdit]: false,
  [ReviewWriteEndpoint.PullCommentReaction]: true,
  [ReviewWriteEndpoint.PullCommentReply]: false,
  [ReviewWriteEndpoint.ReviewCreate]: false,
  [ReviewWriteEndpoint.ReviewEdit]: false,
  [ReviewWriteEndpoint.ReviewSubmit]: false,
} as const satisfies Record<ReviewWriteEndpoint, boolean>);

const EndpointTargetReaders = Object.freeze({
  [ReviewWriteTargetKind.Anchor]: restAnchorClassOf,
  [ReviewWriteTargetKind.Comment]: ({ match, writeClass }) => ({
    gaps: [],
    target: commentTargetOf(match.id),
    writeClass,
  }),
  [ReviewWriteTargetKind.IssueComment]: ({ match, writeClass }) => ({
    gaps: [],
    target: issueCommentTargetOf(match.id),
    writeClass,
  }),
  [ReviewWriteTargetKind.None]: ({ writeClass }) => ({ gaps: [], target: NoTarget, writeClass }),
  [ReviewWriteTargetKind.Review]: ({ match, writeClass }) => ({
    gaps: [],
    target: reviewTargetOf(match.id),
    writeClass,
  }),
} satisfies Record<ReviewWriteEndpointTargetKind, (read: EndpointRead) => ClassedTarget>);

const isUnreadIntegerGroup = (match: RegExpExecArray, name: string): boolean => {
  const text = groupOf(match, name);
  return text !== undefined && integerOf(text) === null;
};

const isRepositoryVariable = (match: RegExpExecArray): boolean =>
  [groupOf(match, 'owner'), groupOf(match, 'repo')].some(
    segment => segment === undefined || isUnresolvedVariable(segment),
  );

const endpointMatchOf = (request: GitHubApiRequest, pattern: RegExp): EndpointMatch | null => {
  const match = pattern.exec(request.endpoint);
  return match === null
    ? null
    : {
        gaps: [
          ...(isUnreadIntegerGroup(match, 'id') ? [ReviewWriteGap.Target] : []),
          ...(isUnreadIntegerGroup(match, 'number') ? [ReviewWriteGap.PullRequest] : []),
          ...(isRepositoryVariable(match) ? [ReviewWriteGap.Repository] : []),
        ],
        id: integerOf(groupOf(match, 'id')),
        owner: segmentOf(groupOf(match, 'owner')),
        pullRequest: integerOf(groupOf(match, 'number')),
        repo: segmentOf(groupOf(match, 'repo')),
      };
};

interface MutationRead {
  readonly argumentOf: (name: string) => GraphQlArgument | null;
  readonly target: ReviewWriteMutationTarget;
}

interface NamingMutationRead {
  readonly argumentOf: (name: string) => GraphQlArgument | null;
  readonly target: Extract<ReviewWriteMutationTarget, { readonly argument: string }>;
}

interface MutationPullRequestRead {
  readonly argumentOf: (name: string) => GraphQlArgument | null;
  readonly isRequiredByTarget: boolean;
  readonly pullRequest: null | ReviewWriteMutationPullRequest;
}

interface PullRequestNodeRead {
  readonly gaps: readonly ReviewWriteGap[];
  readonly pullRequestNodeId: null | string;
}

const valueOf = (argument: GraphQlArgument | null): null | string => argument?.value ?? null;

const resolvedValueOf = (argument: GraphQlArgument | null): null | string =>
  argument === null || argument.isUnresolvedReference ? null : argument.value;

const isUnresolvedReference = (argument: GraphQlArgument | null): boolean =>
  argument?.isUnresolvedReference === true;

const graphQlEventGapsOf = (event: GraphQlArgument | null) =>
  isUnresolvedReference(event) ? [ReviewWriteGap.Event] : [];

const expectedTargetReadOf = (target: WriteTarget): TargetRead => ({
  gaps: expectedTargetGapsOf(target),
  isPullRequestRequired: false,
  target,
});

const namedReviewReadOf = (named: GraphQlArgument | null): TargetRead =>
  named === null ? PendingReviewRead : expectedTargetReadOf(nodeTargetOf(resolvedValueOf(named)));

const reviewIdReadOf = ({ argumentOf, target }: MutationRead): OptionalRead<string> =>
  target.reviewArgument === undefined
    ? UnnamedRead
    : optionalTextOf(argumentOf(target.reviewArgument));

const anchorReadOf = ({ argumentOf, target }: MutationRead): TargetRead => {
  const line = argumentOf('line');
  const reviewId = reviewIdReadOf({ argumentOf, target });
  const range = anchorRangeReadOf({
    startLine: argumentOf('startLine'),
    startSide: argumentOf('startSide'),
    subjectType: argumentOf('subjectType'),
  });
  const anchor = anchorTargetOf({
    ...(reviewId.value === undefined ? {} : { reviewId: reviewId.value }),
    ...range.fields,
    line: integerOf(valueOf(line)),
    path: resolvedValueOf(argumentOf('path')),
    side: valueOf(argumentOf('side')),
  });
  return {
    gaps: [
      ...(isUnresolvedReference(line) ? [ReviewWriteGap.Target] : expectedTargetGapsOf(anchor)),
      ...reviewId.gaps,
      ...range.gaps,
    ],
    isPullRequestRequired: false,
    target: anchor,
  };
};

const threadReadOf = ({ argumentOf, target }: NamingMutationRead): TargetRead => {
  const reviewId = reviewIdReadOf({ argumentOf, target });
  const thread = threadTargetOf(
    resolvedValueOf(argumentOf(target.argument)),
    reviewId.value === undefined ? {} : { reviewId: reviewId.value },
  );
  return {
    gaps: [...expectedTargetGapsOf(thread), ...reviewId.gaps],
    isPullRequestRequired: false,
    target: thread,
  };
};

const mutationTargetOf = ({ argumentOf, target }: MutationRead): TargetRead => {
  switch (target.kind) {
    case ReviewWriteTargetKind.Anchor: {
      return anchorReadOf({ argumentOf, target });
    }
    case ReviewWriteTargetKind.Node: {
      return expectedTargetReadOf(nodeTargetOf(resolvedValueOf(argumentOf(target.argument))));
    }
    case ReviewWriteTargetKind.None: {
      return { gaps: [], isPullRequestRequired: false, target: NoTarget };
    }
    case ReviewWriteTargetKind.Review: {
      return target.argument === undefined
        ? PendingReviewRead
        : namedReviewReadOf(argumentOf(target.argument));
    }
    case ReviewWriteTargetKind.Thread: {
      return threadReadOf({ argumentOf, target });
    }
  }
};

const mutationPullRequestOf = ({
  argumentOf,
  isRequiredByTarget,
  pullRequest,
}: MutationPullRequestRead): PullRequestNodeRead => {
  if (pullRequest === null) {
    return { gaps: [], pullRequestNodeId: null };
  }
  const named = argumentOf(pullRequest.argument);
  const pullRequestNodeId = resolvedValueOf(named);
  return {
    gaps:
      pullRequestNodeId === null &&
      (pullRequest.isRequired || isRequiredByTarget || isUnresolvedReference(named))
        ? [ReviewWriteGap.PullRequest]
        : [],
    pullRequestNodeId,
  };
};

const mutationBodyGapsOf = (request: GitHubApiRequest, body: GraphQlArgument | null) =>
  !request.bodyIsKnown || isUnresolvedReference(body) ? [ReviewWriteGap.Body] : [];

const isReviewMutation = (name: string): name is ReviewWriteMutation =>
  Object.hasOwn(ReviewWriteMutations, name);

const argumentReaderOf =
  (request: GitHubApiRequest, query: string) =>
  (name: string): GraphQlArgument | null =>
    request.graphQlArgumentOf({ name, query });

/**
 * Reads the review writes of one `gh api` request, REST or GraphQL.
 */
export class ApiRequestReader {
  readonly #request: GitHubApiRequest;

  private constructor(request: GitHubApiRequest) {
    this.#request = request;
  }

  public get calls(): ReviewWriteCallData[] {
    if (!this.#request.isWrite) {
      return [];
    }
    return this.#request.endpoint === GraphQlEndpoint ? this.#graphQlCalls : this.#restCalls;
  }

  get #graphQlCalls(): ReviewWriteCallData[] {
    return this.#request.graphQlMutationTexts.flatMap(({ name, query }) => {
      if (!isReviewMutation(name)) {
        return [];
      }
      const argumentOf = argumentReaderOf(this.#request, query);
      const body = argumentOf('body');
      const event = argumentOf('event');
      const targetRead = mutationTargetOf({
        argumentOf,
        target: ReviewWriteMutations[name].target,
      });
      const pullRequestRead = mutationPullRequestOf({
        argumentOf,
        isRequiredByTarget: targetRead.isPullRequestRequired,
        pullRequest: ReviewWriteMutations[name].pullRequest,
      });
      return [
        {
          body: resolvedValueOf(body),
          event: resolvedValueOf(event),
          gaps: [
            ...targetRead.gaps,
            ...pullRequestRead.gaps,
            ...mutationBodyGapsOf(this.#request, body),
            ...graphQlEventGapsOf(event),
          ],
          numberMayBeIssue: false,
          owner: null,
          pullRequest: null,
          pullRequestNodeId: pullRequestRead.pullRequestNodeId,
          repo: null,
          target: targetRead.target,
          writeClass: ReviewWriteMutations[name].writeClass,
        },
      ];
    });
  }

  get #restCalls(): ReviewWriteCallData[] {
    return Object.values(ReviewWriteEndpoint).flatMap(endpoint => {
      if (this.#request.method !== ReviewWriteEndpoints[endpoint].method) {
        return [];
      }
      const match = endpointMatchOf(this.#request, ReviewWriteEndpoints[endpoint].pattern);
      if (match === null) {
        return [];
      }
      const event = this.#request.fields.get('event') ?? null;
      const classed = EndpointTargetReaders[ReviewWriteEndpoints[endpoint].targetKind]({
        match,
        request: this.#request,
        writeClass: ReviewWriteEndpoints[endpoint].writeClass,
      });
      return [
        {
          ...classed,
          body: restBodyOf(this.#request),
          event: resolvedOf(event),
          gaps: [
            ...match.gaps,
            ...classed.gaps,
            ...bodyGapsOf(this.#request),
            ...eventGapsOf(event),
          ],
          numberMayBeIssue: EndpointNumbersMayBeIssues[endpoint],
          owner: match.owner,
          pullRequest: match.pullRequest,
          pullRequestNodeId: null,
          repo: match.repo,
        },
      ];
    });
  }

  public static of(request: GitHubApiRequest): ApiRequestReader {
    return new ApiRequestReader(request);
  }
}

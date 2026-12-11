import type { RequestContext } from '../api/context.mts';
import type { RemoteCommit } from '../store/remote.mts';
import type { FakeComment, FakeIssue, FakeReview, FakeReviewComment, FakeStatus, FakeThread } from '../store/types.mts';

import { htmlUrlOf } from '../api/context.mts';
import { searchIssues } from '../api/rest.mts';
import { combinedStateOf, FakeGitHubError, latestStatusesOf } from '../store/service.mts';

import { connectionOf, GraphQLFieldError } from './executor.mts';

type Args = Readonly<Record<string, unknown>>;

type Node = Record<string, unknown>;

const upper = (value: string): string => value.toUpperCase();

/**
 * Splits a GraphQL node id into its type prefix and its key: `PR_12` is pull request 12.
 */
const decodeId = (id: unknown): { readonly key: string; readonly prefix: string } => {
  const text = String(id);
  const index = text.indexOf('_');
  return index === -1 ? { key: text, prefix: '' } : { key: text.slice(index + 1), prefix: text.slice(0, index) };
};

/**
 * Builds the GraphQL resolver graph over one request's state: each function builds the node GitHub
 * would return, with its connection fields paging through the store.
 */
export class Graph {
  readonly #context: RequestContext;

  public constructor(context: RequestContext) {
    this.#context = context;
  }

  get #state() {
    return this.#context.state;
  }

  public query(): Node {
    return {
      __typename: 'Query',
      node: (args: Args) => this.node(args.id),
      nodes: (args: Args) => (Array.isArray(args.ids) ? args.ids.map(id => this.node(id)) : []),
      rateLimit: { cost: 1, limit: 5000, remaining: 5000, resetAt: new Date().toISOString(), used: 0 },
      repository: (args: Args) => this.#repositoryFor(args),
      search: (args: Args) => {
        const query = String(args.query ?? '');
        const matches = searchIssues(this.#context, query);
        const connection = connectionOf(matches, args, issue => this.issueOrPull(issue));
        return { ...connection, issueCount: matches.length };
      },
      user: (args: Args) => this.user(String(args.login)),
      viewer: this.user(this.#context.actor),
    };
  }

  public mutation(): Node {
    const github = this.#context.github;
    const actor = this.#context.actor;
    const input = (args: Args): Record<string, unknown> => (args.input ?? {}) as Record<string, unknown>;
    const refreshed = <Output,>(make: () => Output): Output => {
      this.#context.state = this.#context.refresh();
      return make();
    };
    const threadIdOf = (value: unknown): number => {
      const { key, prefix } = decodeId(value);
      if (prefix !== 'PRRT') throw new GraphQLFieldError(`Could not resolve to a node with the global id of '${String(value)}'`, 'NOT_FOUND');
      return Number(key);
    };
    const pullNumberOf = (value: unknown): number => {
      const { key, prefix } = decodeId(value);
      if (prefix !== 'PR') throw new GraphQLFieldError(`Could not resolve to a PullRequest with the id of '${String(value)}'`, 'NOT_FOUND');
      return Number(key);
    };
    const reviewOf = (value: unknown): FakeReview => {
      const { key } = decodeId(value);
      const review = this.#state.reviews.find(item => item.id === Number(key));
      if (review === undefined) throw new GraphQLFieldError(`Could not resolve to a node with the global id of '${String(value)}'`, 'NOT_FOUND');
      return review;
    };
    const guard = <Output,>(run: () => Output): Output => {
      try {
        return run();
      } catch (error) {
        if (error instanceof FakeGitHubError) throw new GraphQLFieldError(error.message, error.status === 404 ? 'NOT_FOUND' : 'UNPROCESSABLE');
        throw error;
      }
    };
    return {
      __typename: 'Mutation',
      addComment: (args: Args) => guard(() => {
        const { key } = decodeId(input(args).subjectId);
        const comment = github.createComment(actor, Number(key), String(input(args).body ?? ''));
        return refreshed(() => ({ clientMutationId: null, commentEdge: { node: this.comment(comment) }, subject: this.node(input(args).subjectId) }));
      }),
      addPullRequestReview: (args: Args) => guard(() => {
        const values = input(args);
        const threads = (Array.isArray(values.threads) ? values.threads : Array.isArray(values.comments) ? values.comments : []) as Record<string, unknown>[];
        const review = github.createReview(actor, pullNumberOf(values.pullRequestId), {
          body: typeof values.body === 'string' ? values.body : undefined,
          comments: threads.map(thread => ({
            body: String(thread.body ?? ''),
            line: typeof thread.line === 'number' ? thread.line : typeof thread.position === 'number' ? thread.position : undefined,
            path: String(thread.path ?? ''),
            side: typeof thread.side === 'string' ? thread.side : undefined,
          })),
          commitId: typeof values.commitOID === 'string' ? values.commitOID : undefined,
          event: typeof values.event === 'string' ? values.event : undefined,
        });
        return refreshed(() => ({ clientMutationId: null, pullRequestReview: this.review(review) }));
      }),
      addPullRequestReviewComment: (args: Args) => guard(() => {
        const values = input(args);
        const review = reviewOf(values.pullRequestReviewId);
        const inReplyTo = values.inReplyTo === undefined ? undefined : Number(decodeId(values.inReplyTo).key);
        const comment = github.createReviewComment(actor, review.pullNumber, {
          body: String(values.body ?? ''),
          inReplyTo,
          line: typeof values.line === 'number' ? values.line : undefined,
          path: typeof values.path === 'string' ? values.path : undefined,
        });
        return refreshed(() => ({ clientMutationId: null, comment: this.reviewComment(comment) }));
      }),
      addPullRequestReviewThread: (args: Args) => guard(() => {
        const values = input(args);
        const number = values.pullRequestId === undefined ? reviewOf(values.pullRequestReviewId).pullNumber : pullNumberOf(values.pullRequestId);
        const comment = github.addPendingComment(actor, number, {
          body: String(values.body ?? ''),
          line: typeof values.line === 'number' ? values.line : undefined,
          path: String(values.path ?? ''),
          side: typeof values.side === 'string' ? values.side : undefined,
        });
        return refreshed(() => {
          const thread = this.#state.threads.find(item => item.id === comment.threadId);
          return { clientMutationId: null, thread: thread === undefined ? null : this.thread(thread) };
        });
      }),
      addPullRequestReviewThreadReply: (args: Args) => guard(() => {
        const values = input(args);
        const thread = this.#state.threads.find(item => item.id === threadIdOf(values.pullRequestReviewThreadId));
        if (thread === undefined) throw new GraphQLFieldError('Could not resolve the thread', 'NOT_FOUND');
        const comment = github.createReviewComment(actor, thread.pullNumber, { body: String(values.body ?? ''), inReplyTo: thread.rootCommentId });
        return refreshed(() => ({ clientMutationId: null, comment: this.reviewComment(comment) }));
      }),
      closePullRequest: (args: Args) => guard(() => {
        const number = pullNumberOf(input(args).pullRequestId);
        github.updateIssue(actor, number, { state: 'closed' });
        return refreshed(() => ({ clientMutationId: null, pullRequest: this.pull(github.issue(this.#state, number)) }));
      }),
      convertPullRequestToDraft: (args: Args) => guard(() => {
        const number = pullNumberOf(input(args).pullRequestId);
        github.setDraft(actor, number, true);
        return refreshed(() => ({ clientMutationId: null, pullRequest: this.pull(github.issue(this.#state, number)) }));
      }),
      deleteIssueComment: (args: Args) => guard(() => {
        github.deleteComment(actor, Number(decodeId(input(args).id).key));
        return { clientMutationId: null };
      }),
      deletePullRequestReview: (args: Args) => guard(() => {
        const review = reviewOf(input(args).pullRequestReviewId);
        const deleted = github.deletePendingReview(actor, review.pullNumber, review.id);
        return { clientMutationId: null, pullRequestReview: this.review(deleted) };
      }),
      deletePullRequestReviewComment: (args: Args) => guard(() => {
        const id = Number(decodeId(input(args).id).key);
        const comment = this.#state.reviewComments.find(item => item.id === id);
        github.deleteReviewComment(actor, id);
        return refreshed(() => {
          const review = this.#state.reviews.find(item => item.id === comment?.reviewId);
          return { clientMutationId: null, pullRequestReview: review === undefined ? null : this.review(review) };
        });
      }),
      dismissPullRequestReview: (args: Args) => guard(() => {
        const review = reviewOf(input(args).pullRequestReviewId);
        const dismissed = github.dismissReview(actor, review.pullNumber, review.id, String(input(args).message ?? ''));
        return { clientMutationId: null, pullRequestReview: this.review(dismissed) };
      }),
      markPullRequestReadyForReview: (args: Args) => guard(() => {
        const number = pullNumberOf(input(args).pullRequestId);
        github.setDraft(actor, number, false);
        return refreshed(() => ({ clientMutationId: null, pullRequest: this.pull(github.issue(this.#state, number)) }));
      }),
      mergePullRequest: (args: Args) => guard(() => {
        const values = input(args);
        const number = pullNumberOf(values.pullRequestId);
        const method = String(values.mergeMethod ?? 'MERGE').toLowerCase();
        github.merge(actor, number, {
          body: typeof values.commitBody === 'string' ? values.commitBody : undefined,
          method: method === 'squash' || method === 'rebase' ? method : 'merge',
          sha: typeof values.expectedHeadOid === 'string' ? values.expectedHeadOid : undefined,
          title: typeof values.commitHeadline === 'string' ? values.commitHeadline : undefined,
        });
        return refreshed(() => ({ clientMutationId: null, pullRequest: this.pull(github.issue(this.#state, number)) }));
      }),
      minimizeComment: (args: Args) => guard(() => {
        github.minimizeComment(actor, Number(decodeId(input(args).subjectId).key));
        return { clientMutationId: null, minimizedComment: { isMinimized: true, minimizedReason: String(input(args).classifier ?? 'OUTDATED') } };
      }),
      reopenPullRequest: (args: Args) => guard(() => {
        const number = pullNumberOf(input(args).pullRequestId);
        github.updateIssue(actor, number, { state: 'open' });
        return refreshed(() => ({ clientMutationId: null, pullRequest: this.pull(github.issue(this.#state, number)) }));
      }),
      requestReviews: (args: Args) => guard(() => {
        const values = input(args);
        const number = pullNumberOf(values.pullRequestId);
        const logins = (Array.isArray(values.userIds) ? values.userIds : []).map(id => decodeId(id).key);
        github.requestReviewers(actor, number, logins);
        return refreshed(() => ({ clientMutationId: null, pullRequest: this.pull(github.issue(this.#state, number)) }));
      }),
      resolveReviewThread: (args: Args) => guard(() => {
        const thread = github.setThreadResolved(actor, threadIdOf(input(args).threadId), true);
        return refreshed(() => ({ clientMutationId: null, thread: this.thread(thread) }));
      }),
      submitPullRequestReview: (args: Args) => guard(() => {
        const values = input(args);
        const review = values.pullRequestReviewId === undefined
          ? this.#state.reviews.find(item => item.pullNumber === pullNumberOf(values.pullRequestId) && item.author === actor && item.state === 'PENDING')
          : reviewOf(values.pullRequestReviewId);
        if (review === undefined) throw new GraphQLFieldError('No pending review to submit', 'NOT_FOUND');
        const submitted = github.submitReview(actor, review.pullNumber, review.id, String(values.event ?? 'COMMENT'), typeof values.body === 'string' ? values.body : undefined);
        return refreshed(() => ({ clientMutationId: null, pullRequestReview: this.review(submitted) }));
      }),
      unresolveReviewThread: (args: Args) => guard(() => {
        const thread = github.setThreadResolved(actor, threadIdOf(input(args).threadId), false);
        return refreshed(() => ({ clientMutationId: null, thread: this.thread(thread) }));
      }),
      updateIssueComment: (args: Args) => guard(() => {
        const comment = github.updateComment(actor, Number(decodeId(input(args).id).key), String(input(args).body ?? ''));
        return { clientMutationId: null, issueComment: this.comment(comment) };
      }),
      updatePullRequest: (args: Args) => guard(() => {
        const values = input(args);
        const number = pullNumberOf(values.pullRequestId);
        github.updateIssue(actor, number, {
          base: typeof values.baseRefName === 'string' ? values.baseRefName : undefined,
          body: typeof values.body === 'string' ? values.body : undefined,
          state: values.state === 'CLOSED' ? 'closed' : values.state === 'OPEN' ? 'open' : undefined,
          title: typeof values.title === 'string' ? values.title : undefined,
        });
        return refreshed(() => ({ clientMutationId: null, pullRequest: this.pull(github.issue(this.#state, number)) }));
      }),
      updatePullRequestReview: (args: Args) => guard(() => {
        const review = reviewOf(input(args).pullRequestReviewId);
        const updated = github.updateReview(actor, review.pullNumber, review.id, String(input(args).body ?? ''));
        return { clientMutationId: null, pullRequestReview: this.review(updated) };
      }),
      updatePullRequestReviewComment: (args: Args) => guard(() => {
        const comment = github.updateReviewComment(actor, Number(decodeId(input(args).pullRequestReviewCommentId).key), String(input(args).body ?? ''));
        return { clientMutationId: null, pullRequestReviewComment: this.reviewComment(comment) };
      }),
    };
  }

  public node(id: unknown): null | Node {
    const { key, prefix } = decodeId(id);
    const state = this.#state;
    switch (prefix) {
      case 'PR':
      case 'I': {
        const issue = state.issues.find(item => item.number === Number(key));
        return issue === undefined ? null : this.issueOrPull(issue);
      }
      case 'PRR': {
        const review = state.reviews.find(item => item.id === Number(key));
        return review === undefined ? null : this.review(review);
      }
      case 'PRRC': {
        const comment = state.reviewComments.find(item => item.id === Number(key));
        return comment === undefined ? null : this.reviewComment(comment);
      }
      case 'PRRT': {
        const thread = state.threads.find(item => item.id === Number(key));
        return thread === undefined ? null : this.thread(thread);
      }
      case 'IC': {
        const comment = state.comments.find(item => item.id === Number(key));
        return comment === undefined ? null : this.comment(comment);
      }
      case 'U':
        return this.user(key);
      default:
        return null;
    }
  }

  public user(login: null | string): null | Node {
    if (login === null) return null;
    const user = this.#context.github.user(this.#state, login);
    return {
      __typename: user.type,
      avatarUrl: '',
      databaseId: user.id,
      email: '',
      id: `U_${user.login}`,
      login: user.login,
      name: user.name,
      url: `https://github.com/${user.login}`,
    };
  }

  public issueOrPull(issue: FakeIssue): Node {
    return issue.pull === undefined ? this.issue(issue) : this.pull(issue);
  }

  public issue(issue: FakeIssue): Node {
    const state = this.#state;
    const comments = state.comments.filter(comment => comment.issueNumber === issue.number);
    const closers = state.issues.filter(
      item => item.pull !== undefined && this.#context.github.closingIssuesOf(state, item).some(closing => closing.number === issue.number),
    );
    return {
      __typename: 'Issue',
      assignees: (args: Args) => connectionOf(issue.assignees, args, login => this.user(login)),
      author: this.user(issue.author),
      body: issue.body,
      bodyText: issue.body,
      closed: issue.state === 'closed',
      closedAt: issue.closedAt,
      closedByPullRequestsReferences: (args: Args) => connectionOf(closers, args, item => this.pull(item)),
      comments: (args: Args) => connectionOf(comments, args, comment => this.comment(comment)),
      createdAt: issue.createdAt,
      databaseId: issue.id,
      id: `I_${issue.number}`,
      labels: (args: Args) => connectionOf(issue.labels, args, name => this.label(name)),
      milestone: this.milestone(issue.milestone),
      number: issue.number,
      parent: null,
      repository: () => this.#repository(),
      state: upper(issue.state),
      stateReason: issue.stateReason === null ? null : upper(issue.stateReason),
      subIssues: (args: Args) => connectionOf([], args),
      title: issue.title,
      updatedAt: issue.updatedAt,
      url: htmlUrlOf(state, `/issues/${issue.number}`),
      viewerDidAuthor: issue.author === this.#context.actor,
    };
  }

  public pull(issue: FakeIssue): Node {
    const github = this.#context.github;
    const state = this.#state;
    const pull = issue.pull;
    if (pull === undefined) return this.issue(issue);
    let view: ReturnType<typeof github.view> | undefined;
    const viewOf = () => (view ??= github.view(state, issue));
    const files = () => {
      const current = viewOf();
      return current.baseSha === null ? [] : github.remote.changedFiles(current.baseSha, current.headSha);
    };
    const reviews = state.reviews.filter(review => review.pullNumber === issue.number);
    const visibleReviews = reviews.filter(review => review.state !== 'PENDING' || review.author === this.#context.actor);
    const threads = state.threads.filter(thread => thread.pullNumber === issue.number).filter(thread => {
      const root = state.reviewComments.find(comment => comment.id === thread.rootCommentId);
      const review = state.reviews.find(item => item.id === root?.reviewId);
      return review?.state !== 'PENDING' || review.author === this.#context.actor;
    });
    const comments = state.comments.filter(comment => comment.issueNumber === issue.number);
    return {
      ...this.issue(issue),
      __typename: 'PullRequest',
      additions: () => files().reduce((sum, file) => sum + file.additions, 0),
      autoMergeRequest: null,
      baseRef: () => ({ __typename: 'Ref', name: pull.base, target: this.#commit(viewOf().baseSha) }),
      baseRefName: pull.base,
      baseRefOid: () => viewOf().baseSha,
      baseRepository: () => this.#repository(),
      changedFiles: () => files().length,
      closingIssuesReferences: (args: Args) => connectionOf(viewOf().closingIssues, args, item => this.issue(item)),
      commits: (args: Args) => connectionOf(viewOf().commits, args, commit => ({ __typename: 'PullRequestCommit', commit: this.#commitNode(commit), id: `PRC_${commit.sha}` })),
      deletions: () => files().reduce((sum, file) => sum + file.deletions, 0),
      files: (args: Args) => connectionOf(files(), args, file => ({ additions: file.additions, changeType: upper(file.status), deletions: file.deletions, path: file.path })),
      headRef: () => (pull.merged || issue.state !== 'open' ? null : { __typename: 'Ref', name: pull.head, target: this.#commit(viewOf().headSha) }),
      headRefName: pull.head,
      headRefOid: () => viewOf().headSha,
      headRepository: () => this.#repository(),
      headRepositoryOwner: this.user(state.repository.owner),
      id: `PR_${issue.number}`,
      isCrossRepository: false,
      isDraft: pull.draft,
      isInMergeQueue: false,
      latestOpinionatedReviews: (args: Args) =>
        connectionOf(github.latestReviewsOf(state, issue.number).filter(review => review.state !== 'COMMENTED'), args, review => this.review(review)),
      latestReviews: (args: Args) => connectionOf(github.latestReviewsOf(state, issue.number), args, review => this.review(review)),
      maintainerCanModify: false,
      mergeCommit: () => this.#commit(pull.mergeCommitSha),
      mergeStateStatus: () => viewOf().mergeStateStatus,
      mergeable: () => viewOf().mergeable,
      merged: pull.merged,
      mergedAt: pull.mergedAt,
      mergedBy: this.user(pull.mergedBy),
      permalink: htmlUrlOf(state, `/pull/${issue.number}`),
      potentialMergeCommit: null,
      reviewDecision: () => viewOf().reviewDecision,
      reviewRequests: (args: Args) =>
        connectionOf(pull.requestedReviewers, args, login => ({ __typename: 'ReviewRequest', asCodeOwner: false, requestedReviewer: this.user(login) })),
      reviewThreads: (args: Args) => connectionOf(threads, args, thread => this.thread(thread)),
      reviews: (args: Args) => {
        const states = Array.isArray(args.states) ? args.states.map(String) : null;
        const author = typeof args.author === 'string' ? args.author : null;
        return connectionOf(
          visibleReviews.filter(review => (states === null || states.includes(review.state)) && (author === null || review.author === author)),
          args,
          review => this.review(review),
        );
      },
      state: () => viewOf().state,
      statusCheckRollup: () => this.#rollup(viewOf().headSha),
      timelineItems: (args: Args) => connectionOf([], args),
      title: issue.title,
      totalCommentsCount: comments.length,
      url: htmlUrlOf(state, `/pull/${issue.number}`),
      viewerCanMergeAsAdmin: true,
    };
  }

  public review(review: FakeReview): Node {
    const comments = this.#state.reviewComments.filter(comment => comment.reviewId === review.id);
    return {
      __typename: 'PullRequestReview',
      author: this.user(review.author),
      authorAssociation: 'OWNER',
      body: review.body,
      bodyText: review.body,
      comments: (args: Args) => connectionOf(comments, args, comment => this.reviewComment(comment)),
      commit: this.#commit(review.commitId),
      createdAt: review.submittedAt ?? new Date().toISOString(),
      databaseId: review.id,
      id: `PRR_${review.id}`,
      pullRequest: () => this.pull(this.#context.github.issue(this.#state, review.pullNumber)),
      state: review.state,
      submittedAt: review.submittedAt,
      url: htmlUrlOf(this.#state, `/pull/${review.pullNumber}#pullrequestreview-${review.id}`),
      viewerDidAuthor: review.author === this.#context.actor,
    };
  }

  public reviewComment(comment: FakeReviewComment): Node {
    const review = this.#state.reviews.find(item => item.id === comment.reviewId);
    const replyTo = comment.inReplyTo === null ? null : this.#state.reviewComments.find(item => item.id === comment.inReplyTo);
    const outdated = this.#isOutdated(comment);
    return {
      __typename: 'PullRequestReviewComment',
      author: this.user(comment.author),
      authorAssociation: 'OWNER',
      body: comment.body,
      bodyText: comment.body,
      commit: this.#commit(comment.commitId),
      createdAt: comment.createdAt,
      databaseId: comment.id,
      diffHunk: '',
      id: `PRRC_${comment.id}`,
      isMinimized: false,
      line: outdated ? null : comment.line,
      originalCommit: this.#commit(comment.commitId),
      originalLine: comment.line,
      originalStartLine: null,
      outdated,
      path: comment.path,
      pullRequest: () => this.pull(this.#context.github.issue(this.#state, comment.pullNumber)),
      pullRequestReview: review === undefined ? null : () => this.review(review),
      replyTo: replyTo === undefined || replyTo === null ? null : { __typename: 'PullRequestReviewComment', databaseId: replyTo.id, id: `PRRC_${replyTo.id}` },
      startLine: null,
      state: review?.state === 'PENDING' ? 'PENDING' : 'SUBMITTED',
      subjectType: 'LINE',
      updatedAt: comment.updatedAt,
      url: htmlUrlOf(this.#state, `/pull/${comment.pullNumber}#discussion_r${comment.id}`),
      viewerDidAuthor: comment.author === this.#context.actor,
    };
  }

  public thread(thread: FakeThread): Node {
    const comments = this.#state.reviewComments.filter(comment => comment.threadId === thread.id);
    const root = comments.find(comment => comment.id === thread.rootCommentId) ?? comments[0];
    const outdated = root === undefined ? false : this.#isOutdated(root);
    return {
      __typename: 'PullRequestReviewThread',
      comments: (args: Args) => connectionOf(comments, args, comment => this.reviewComment(comment)),
      diffSide: root?.side ?? 'RIGHT',
      id: `PRRT_${thread.id}`,
      isCollapsed: thread.resolved,
      isOutdated: outdated,
      isResolved: thread.resolved,
      line: outdated ? null : (root?.line ?? null),
      originalLine: root?.line ?? null,
      path: root?.path ?? '',
      pullRequest: () => this.pull(this.#context.github.issue(this.#state, thread.pullNumber)),
      resolvedBy: this.user(thread.resolvedBy),
      startDiffSide: null,
      startLine: null,
      subjectType: 'LINE',
      viewerCanResolve: true,
      viewerCanUnresolve: true,
    };
  }

  public comment(comment: FakeComment): Node {
    return {
      __typename: 'IssueComment',
      author: this.user(comment.author),
      authorAssociation: 'OWNER',
      body: comment.body,
      bodyText: comment.body,
      createdAt: comment.createdAt,
      databaseId: comment.id,
      id: `IC_${comment.id}`,
      isMinimized: comment.minimized,
      minimizedReason: comment.minimized ? 'outdated' : null,
      updatedAt: comment.updatedAt,
      url: htmlUrlOf(this.#state, `/pull/${comment.issueNumber}#issuecomment-${comment.id}`),
      viewerDidAuthor: comment.author === this.#context.actor,
    };
  }

  public label(name: string): Node {
    const label = this.#state.labels.find(item => item.name.toLowerCase() === name.toLowerCase());
    return { __typename: 'Label', color: label?.color ?? 'ededed', description: label?.description ?? '', id: `LA_${label?.id ?? 0}`, name };
  }

  public milestone(number: null | number): null | Node {
    const milestone = this.#state.milestones.find(item => item.number === number);
    if (milestone === undefined) return null;
    const issues = this.#state.issues.filter(issue => issue.milestone === milestone.number);
    return {
      __typename: 'Milestone',
      description: milestone.description,
      id: `MI_${milestone.number}`,
      issues: (args: Args) => {
        const states = Array.isArray(args.states) ? args.states.map(String) : null;
        return connectionOf(
          issues.filter(issue => issue.pull === undefined && (states === null || states.includes(upper(issue.state)))),
          args,
          issue => this.issue(issue),
        );
      },
      number: milestone.number,
      state: upper(milestone.state),
      title: milestone.title,
    };
  }

  #commit(sha: null | string): null | Node {
    if (sha === null) return null;
    const commit = this.#context.github.remote.commit(sha);
    return commit === null ? { __typename: 'Commit', oid: sha } : this.#commitNode(commit);
  }

  #commitNode(commit: RemoteCommit): Node {
    return {
      __typename: 'Commit',
      abbreviatedOid: commit.sha.slice(0, 7),
      author: { date: commit.date, email: commit.authorEmail, name: commit.authorName, user: null },
      authoredDate: commit.date,
      committedDate: commit.date,
      id: `C_${commit.sha}`,
      message: commit.message,
      messageBody: commit.message.split('\n').slice(2).join('\n'),
      messageHeadline: commit.message.split('\n')[0] ?? '',
      oid: commit.sha,
      parents: (args: Args) => connectionOf(commit.parents, args, sha => ({ __typename: 'Commit', oid: sha })),
      status: () => {
        const statuses = latestStatusesOf(this.#state, commit.sha);
        return statuses.length === 0
          ? null
          : { contexts: statuses.map(status => this.#statusContext(status)), state: upper(combinedStateOf(statuses)) };
      },
      statusCheckRollup: () => this.#rollup(commit.sha),
      url: htmlUrlOf(this.#state, `/commit/${commit.sha}`),
    };
  }

  #isOutdated(comment: FakeReviewComment): boolean {
    const issue = this.#state.issues.find(item => item.number === comment.pullNumber);
    const head = issue?.pull === undefined ? null : (this.#context.github.remote.branchSha(issue.pull.head) ?? issue.pull.headSha);
    if (head === null || head === comment.commitId) return false;
    const before = this.#context.github.remote.fileAt(comment.commitId, comment.path);
    const after = this.#context.github.remote.fileAt(head, comment.path);
    if (before === null || after === null || comment.line === null) return before !== after;
    return before.split('\n')[comment.line - 1] !== after.split('\n')[comment.line - 1];
  }

  #repository(): Node {
    const state = this.#state;
    const github = this.#context.github;
    const issues = state.issues.filter(issue => issue.pull === undefined);
    const pulls = state.issues.filter(issue => issue.pull !== undefined);
    const ordered = (items: FakeIssue[], args: Args): FakeIssue[] => {
      const orderBy = (args.orderBy ?? {}) as Record<string, unknown>;
      const field = String(orderBy.field ?? 'CREATED_AT');
      const key = (issue: FakeIssue): string => (field === 'UPDATED_AT' ? issue.updatedAt : `${issue.createdAt}${String(issue.number).padStart(8, '0')}`);
      const sorted = [...items].sort((left, right) => key(left).localeCompare(key(right)));
      return orderBy.direction === 'DESC' ? sorted.reverse() : sorted;
    };
    const stateMatches = (issue: FakeIssue, states: unknown): boolean => {
      if (!Array.isArray(states) && typeof states !== 'string') return true;
      const wanted = (Array.isArray(states) ? states : [states]).map(String);
      const current = issue.pull?.merged === true ? 'MERGED' : upper(issue.state);
      return wanted.includes(current);
    };
    return {
      __typename: 'Repository',
      collaborators: (args: Args) => connectionOf(state.collaborators, args, login => this.user(login)),
      databaseId: state.repository.id,
      defaultBranchRef: { __typename: 'Ref', name: state.repository.defaultBranch, target: () => this.#commit(github.remote.branchSha(state.repository.defaultBranch)) },
      id: 'R_fake',
      isPrivate: false,
      issue: (args: Args) => {
        const issue = state.issues.find(item => item.number === Number(args.number) && item.pull === undefined);
        if (issue === undefined) throw new GraphQLFieldError(`Could not resolve to an Issue with the number of ${String(args.number)}.`, 'NOT_FOUND');
        return this.issue(issue);
      },
      issueOrPullRequest: (args: Args) => {
        const issue = state.issues.find(item => item.number === Number(args.number));
        if (issue === undefined) throw new GraphQLFieldError(`Could not resolve to an issue or pull request with the number of ${String(args.number)}.`, 'NOT_FOUND');
        return this.issueOrPull(issue);
      },
      issues: (args: Args) => {
        const labels = Array.isArray(args.labels) ? args.labels.map(String) : null;
        return connectionOf(
          ordered(issues.filter(issue => stateMatches(issue, args.states) && (labels === null || labels.some(label => issue.labels.includes(label)))), args),
          args,
          issue => this.issue(issue),
        );
      },
      label: (args: Args) => (state.labels.some(label => label.name === args.name) ? this.label(String(args.name)) : null),
      labels: (args: Args) => connectionOf(state.labels, args, label => this.label(label.name)),
      milestone: (args: Args) => this.milestone(Number(args.number)),
      milestones: (args: Args) => connectionOf(state.milestones, args, milestone => this.milestone(milestone.number)),
      name: state.repository.name,
      nameWithOwner: `${state.repository.owner}/${state.repository.name}`,
      object: (args: Args) => {
        const ref = String(args.oid ?? args.expression ?? '');
        if (ref.includes(':')) {
          const [rev = '', path = ''] = ref.split(':');
          const text = github.remote.fileAt(rev, path);
          return text === null ? null : { __typename: 'Blob', byteSize: text.length, isBinary: false, isTruncated: false, oid: ref, text };
        }
        const commit = github.remote.commit(ref);
        if (commit !== null) return this.#commitNode(commit);
        const text = github.remote.fileAt(ref, '');
        return text === null ? null : { __typename: 'Blob', byteSize: text.length, isBinary: false, isTruncated: false, oid: ref, text };
      },
      owner: { __typename: 'User', id: `U_${state.repository.owner}`, login: state.repository.owner },
      pullRequest: (args: Args) => {
        const issue = state.issues.find(item => item.number === Number(args.number) && item.pull !== undefined);
        if (issue === undefined) throw new GraphQLFieldError(`Could not resolve to a PullRequest with the number of ${String(args.number)}.`, 'NOT_FOUND');
        return this.pull(issue);
      },
      pullRequests: (args: Args) => {
        const labels = Array.isArray(args.labels) ? args.labels.map(String) : null;
        return connectionOf(
          ordered(
            pulls.filter(
              issue =>
                stateMatches(issue, args.states) &&
                (typeof args.headRefName !== 'string' || issue.pull?.head === args.headRefName) &&
                (typeof args.baseRefName !== 'string' || issue.pull?.base === args.baseRefName) &&
                (labels === null || labels.some(label => issue.labels.includes(label))),
            ),
            args,
          ),
          args,
          issue => this.pull(issue),
        );
      },
      ref: (args: Args) => {
        const name = String(args.qualifiedName ?? '');
        const sha = github.remote.resolve(name.startsWith('refs/') ? name : `refs/heads/${name}`);
        return sha === null ? null : { __typename: 'Ref', name: name.replace(/^refs\/heads\//, ''), target: this.#commit(sha) };
      },
      url: htmlUrlOf(state),
      viewerPermission: 'ADMIN',
    };
  }

  #repositoryFor(args: Args): Node {
    const state = this.#state;
    if (
      String(args.owner).toLowerCase() !== state.repository.owner.toLowerCase() ||
      String(args.name).toLowerCase() !== state.repository.name.toLowerCase()
    ) {
      throw new GraphQLFieldError(`Could not resolve to a Repository with the name '${String(args.owner)}/${String(args.name)}'.`, 'NOT_FOUND');
    }
    return this.#repository();
  }

  #rollup(sha: string): null | Node {
    const statuses = latestStatusesOf(this.#state, sha);
    if (statuses.length === 0) return null;
    return {
      __typename: 'StatusCheckRollup',
      contexts: (args: Args) => {
        const connection = connectionOf(statuses, args, status => this.#statusContext(status));
        return { ...connection, checkRunCount: 0, statusContextCount: statuses.length };
      },
      state: upper(combinedStateOf(statuses)),
    };
  }

  #statusContext(status: FakeStatus): Node {
    return {
      __typename: 'StatusContext',
      avatarUrl: '',
      context: status.context,
      createdAt: status.createdAt,
      creator: this.user(status.creator),
      description: status.description,
      id: `SC_${status.id}`,
      isRequired: () => this.#state.settings.requiredChecks.includes(status.context),
      state: upper(status.state),
      targetUrl: status.targetUrl,
    };
  }
}

import type { RequestContext } from './context.mts';
import type { FakeIssue } from '../store/types.mts';

import { combinedStateOf, FakeGitHubError, latestStatusesOf } from '../store/service.mts';

import { apiUrlOf, htmlUrlOf, repoSlugOf } from './context.mts';
import {
  commentJson,
  commitJson,
  issueJson,
  labelJson,
  milestoneJson,
  pullJson,
  repositoryJson,
  reviewCommentJson,
  reviewJson,
  statusJson,
  userJson,
} from './rest-shapes.mts';

export interface RestRequest {
  readonly body: unknown;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: string;
  /**
   * The path without a leading slash and without the query, as `repos/o/r/pulls/1`.
   */
  readonly path: string;
  readonly query: URLSearchParams;
}

export interface RestResponse {
  readonly body: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  readonly status: number;
}

type Handler = (context: RequestContext, params: readonly string[], request: RestRequest) => RestResponse;

interface Route {
  readonly handler: Handler;
  readonly method: string;
  readonly pattern: RegExp;
}

const ok = (body: unknown, status = 200): RestResponse => ({ body, status });

const noContent = (): RestResponse => ({ body: '', status: 204 });

const bodyOf = (request: RestRequest): Record<string, unknown> =>
  typeof request.body === 'object' && request.body !== null ? (request.body as Record<string, unknown>) : {};

const stringOf = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const numberOf = (value: unknown): number | undefined =>
  typeof value === 'number' ? value : typeof value === 'string' && value !== '' && !Number.isNaN(Number(value)) ? Number(value) : undefined;

const stringsOf = (value: unknown): string[] | undefined =>
  Array.isArray(value) ? value.map(String) : typeof value === 'string' ? [value] : undefined;

const sortByNewest = <Item extends { readonly number: number }>(items: readonly Item[], direction: null | string): Item[] =>
  [...items].sort((left, right) => (direction === 'asc' ? left.number - right.number : right.number - left.number));

const paged = <Item,>(items: readonly Item[], query: URLSearchParams): Item[] => {
  const perPage = Math.min(Number(query.get('per_page') ?? '30') || 30, 100);
  const page = Number(query.get('page') ?? '1') || 1;
  return items.slice((page - 1) * perPage, page * perPage);
};

/**
 * Returns the Link header GitHub sends on a paginated list, so `gh api --paginate` follows it.
 */
const linkOf = (path: string, query: URLSearchParams, total: number): Readonly<Record<string, string>> => {
  const perPage = Math.min(Number(query.get('per_page') ?? '30') || 30, 100);
  const page = Number(query.get('page') ?? '1') || 1;
  if (page * perPage >= total) return {};
  const next = new URLSearchParams(query);
  next.set('page', String(page + 1));
  return { Link: `<https://api.github.com/${path}?${next.toString()}>; rel="next"` };
};

const list = <Item,>(request: RestRequest, items: readonly Item[], map: (item: Item) => unknown): RestResponse => ({
  body: paged(items, request.query).map(map),
  headers: linkOf(request.path, request.query, items.length),
  status: 200,
});

const pullOrThrow = (context: RequestContext, number: string | undefined): FakeIssue =>
  context.github.pull(context.state, Number(number));

const issueStateFilter = (query: URLSearchParams) => {
  const state = query.get('state') ?? 'open';
  return (issue: FakeIssue): boolean => state === 'all' || issue.state === state;
};

const R = (method: string, path: string, handler: Handler): Route => ({
  handler,
  method,
  pattern: new RegExp(`^${path.replaceAll('{repo}', 'repos/[^/]+/[^/]+').replaceAll(':id', '([^/]+)').replaceAll(':rest', '(.+)')}$`),
});

const Routes: readonly Route[] = [
  R('GET', 'user', context => ok(userJson(context.github.user(context.state, context.actor)))),
  R('GET', 'users/:id', (context, [login]) => {
    const user = context.state.users.find(item => item.login.toLowerCase() === login?.toLowerCase());
    if (user === undefined) throw new FakeGitHubError(404, 'Not Found');
    return ok(userJson(user));
  }),
  R('GET', 'rate_limit', () => ok({ resources: { core: { limit: 5000, remaining: 5000, reset: 0, used: 0 } } })),
  R('GET', '{repo}', context => ok(repositoryJson(context))),

  // Issues
  R('GET', '{repo}/issues', (context, _, request) => {
    const labels = request.query.get('labels')?.split(',').filter(Boolean) ?? [];
    const issues = context.state.issues
      .filter(issueStateFilter(request.query))
      .filter(issue => labels.every(label => issue.labels.includes(label)))
      .filter(issue => request.query.get('milestone') === null || String(issue.milestone) === request.query.get('milestone'));
    return list(request, sortByNewest(issues, request.query.get('direction')), issue => issueJson(context, issue));
  }),
  R('POST', '{repo}/issues', (context, _, request) => {
    const body = bodyOf(request);
    const issue = context.github.createIssue(context.actor, {
      assignees: stringsOf(body.assignees),
      body: stringOf(body.body),
      labels: stringsOf(body.labels),
      milestone: numberOf(body.milestone) ?? null,
      title: stringOf(body.title) ?? '',
    });
    context.state = context.refresh();
    return ok(issueJson(context, issue), 201);
  }),
  R('GET', '{repo}/issues/comments/:id', (context, [id]) => {
    const comment = context.state.comments.find(item => item.id === Number(id));
    if (comment === undefined) throw new FakeGitHubError(404, 'Not Found');
    return ok(commentJson(context, comment));
  }),
  R('PATCH', '{repo}/issues/comments/:id', (context, [id], request) => {
    const comment = context.github.updateComment(context.actor, Number(id), stringOf(bodyOf(request).body) ?? '');
    return ok(commentJson(context, comment));
  }),
  R('DELETE', '{repo}/issues/comments/:id', (context, [id]) => {
    context.github.deleteComment(context.actor, Number(id));
    return noContent();
  }),
  R('POST', '{repo}/issues/comments/:id/reactions', () => ok({ content: '+1', id: 1 }, 201)),
  R('GET', '{repo}/issues/:id', (context, [number]) => ok(issueJson(context, context.github.issue(context.state, Number(number))))),
  R('PATCH', '{repo}/issues/:id', (context, [number], request) => {
    const body = bodyOf(request);
    const issue = context.github.updateIssue(context.actor, Number(number), {
      assignees: stringsOf(body.assignees),
      body: stringOf(body.body),
      labels: stringsOf(body.labels),
      milestone: body.milestone === null ? null : numberOf(body.milestone),
      state: body.state === 'closed' || body.state === 'open' ? body.state : undefined,
      stateReason: stringOf(body.state_reason),
      title: stringOf(body.title),
    });
    context.state = context.refresh();
    return ok(issueJson(context, issue));
  }),
  R('GET', '{repo}/issues/:id/comments', (context, [number], request) =>
    list(request, context.state.comments.filter(comment => comment.issueNumber === Number(number)), comment => commentJson(context, comment)),
  ),
  R('POST', '{repo}/issues/:id/comments', (context, [number], request) =>
    ok(commentJson(context, context.github.createComment(context.actor, Number(number), stringOf(bodyOf(request).body) ?? '')), 201),
  ),
  R('POST', '{repo}/issues/:id/labels', (context, [number], request) => {
    const body = request.body;
    const names = Array.isArray(body) ? body.map(String) : (stringsOf(bodyOf(request).labels) ?? []);
    const issue = context.github.addLabels(context.actor, Number(number), names);
    context.state = context.refresh();
    return ok(issue.labels.map(name => labelJson(context, name)));
  }),
  R('DELETE', '{repo}/issues/:id/labels/:id', (context, [number, label]) => {
    const issue = context.github.removeLabel(context.actor, Number(number), decodeURIComponent(label ?? ''));
    return ok(issue.labels.map(name => labelJson(context, name)));
  }),
  R('POST', '{repo}/issues/:id/reactions', () => ok({ content: '+1', id: 1 }, 201)),
  R('GET', '{repo}/issues/:id/timeline', () => ok([])),
  R('GET', '{repo}/issues/:id/events', () => ok([])),

  // Labels and milestones
  R('GET', '{repo}/labels', (context, _, request) => list(request, context.state.labels, label => labelJson(context, label.name))),
  R('POST', '{repo}/labels', (context, _, request) => {
    const body = bodyOf(request);
    const label = context.github.createLabel(context.actor, { color: stringOf(body.color), description: stringOf(body.description), name: stringOf(body.name) ?? '' });
    context.state = context.refresh();
    return ok(labelJson(context, label.name), 201);
  }),
  R('GET', '{repo}/milestones', (context, _, request) => {
    const state = request.query.get('state') ?? 'open';
    return list(
      request,
      context.state.milestones.filter(milestone => state === 'all' || milestone.state === state),
      milestone => milestoneJson(context, milestone.number),
    );
  }),
  R('POST', '{repo}/milestones', (context, _, request) => {
    const body = bodyOf(request);
    const milestone = context.github.createMilestone(context.actor, { description: stringOf(body.description), title: stringOf(body.title) ?? '' });
    context.state = context.refresh();
    return ok(milestoneJson(context, milestone.number), 201);
  }),
  R('GET', '{repo}/milestones/:id', (context, [number]) => {
    const milestone = milestoneJson(context, Number(number));
    if (milestone === null) throw new FakeGitHubError(404, 'Not Found');
    return ok(milestone);
  }),

  // Pull requests
  R('GET', '{repo}/pulls', (context, _, request) => {
    const head = request.query.get('head');
    const base = request.query.get('base');
    const pulls = context.state.issues
      .filter(issue => issue.pull !== undefined)
      .filter(issueStateFilter(request.query))
      .filter(issue => head === null || issue.pull?.head === (head.includes(':') ? head.split(':')[1] : head))
      .filter(issue => base === null || issue.pull?.base === base);
    return list(request, sortByNewest(pulls, request.query.get('direction')), issue => pullJson(context, issue));
  }),
  R('POST', '{repo}/pulls', (context, _, request) => {
    const body = bodyOf(request);
    const issue = context.github.createPullRequest(context.actor, {
      base: stringOf(body.base),
      body: stringOf(body.body),
      draft: body.draft === true || body.draft === 'true',
      head: stringOf(body.head) ?? '',
      title: stringOf(body.title) ?? '',
    });
    context.state = context.refresh();
    return ok(pullJson(context, context.github.issue(context.state, issue.number)), 201);
  }),
  R('GET', '{repo}/pulls/comments/:id', (context, [id]) => {
    const comment = context.state.reviewComments.find(item => item.id === Number(id));
    if (comment === undefined) throw new FakeGitHubError(404, 'Not Found');
    return ok(reviewCommentJson(context, comment));
  }),
  R('PATCH', '{repo}/pulls/comments/:id', (context, [id], request) =>
    ok(reviewCommentJson(context, context.github.updateReviewComment(context.actor, Number(id), stringOf(bodyOf(request).body) ?? ''))),
  ),
  R('DELETE', '{repo}/pulls/comments/:id', (context, [id]) => {
    context.github.deleteReviewComment(context.actor, Number(id));
    return noContent();
  }),
  R('POST', '{repo}/pulls/comments/:id/reactions', () => ok({ content: '+1', id: 1 }, 201)),
  R('GET', '{repo}/pulls/:id', (context, [number], request) => {
    const issue = pullOrThrow(context, number);
    const accept = request.headers.accept ?? '';
    if (accept.includes('diff') || accept.includes('patch')) {
      const view = context.github.view(context.state, issue);
      return { body: view.baseSha === null ? '' : context.github.remote.diff(view.baseSha, view.headSha), status: 200 };
    }
    return ok(pullJson(context, issue));
  }),
  R('PATCH', '{repo}/pulls/:id', (context, [number], request) => {
    const body = bodyOf(request);
    context.github.updateIssue(context.actor, Number(number), {
      base: stringOf(body.base),
      body: stringOf(body.body),
      state: body.state === 'closed' || body.state === 'open' ? body.state : undefined,
      title: stringOf(body.title),
    });
    context.state = context.refresh();
    return ok(pullJson(context, pullOrThrow(context, number)));
  }),
  R('GET', '{repo}/pulls/:id/files', (context, [number], request) => {
    const view = context.github.view(context.state, pullOrThrow(context, number));
    const files = view.baseSha === null ? [] : context.github.remote.changedFiles(view.baseSha, view.headSha);
    return list(request, files, file => ({
      additions: file.additions,
      changes: file.additions + file.deletions,
      deletions: file.deletions,
      filename: file.path,
      sha: '',
      status: file.status,
    }));
  }),
  R('GET', '{repo}/pulls/:id/commits', (context, [number], request) => {
    const view = context.github.view(context.state, pullOrThrow(context, number));
    return list(request, view.commits, commit => commitJson(context, commit));
  }),
  R('GET', '{repo}/pulls/:id/merge', (context, [number]) => {
    if (pullOrThrow(context, number).pull?.merged === true) return noContent();
    throw new FakeGitHubError(404, 'Not Found');
  }),
  R('PUT', '{repo}/pulls/:id/merge', (context, [number], request) => {
    const body = bodyOf(request);
    const method = stringOf(body.merge_method);
    const merged = context.github.merge(context.actor, Number(number), {
      body: stringOf(body.commit_message),
      method: method === 'squash' || method === 'rebase' || method === 'merge' ? method : 'merge',
      sha: stringOf(body.sha),
      title: stringOf(body.commit_title),
    });
    return ok({ merged: true, message: 'Pull Request successfully merged', sha: merged.sha });
  }),
  R('PUT', '{repo}/pulls/:id/update-branch', () => {
    throw new FakeGitHubError(422, 'The fake GitHub does not update branches; rebase and push instead.');
  }),
  R('GET', '{repo}/pulls/:id/requested_reviewers', (context, [number]) => {
    const issue = pullOrThrow(context, number);
    return ok({ teams: [], users: (issue.pull?.requestedReviewers ?? []).map(login => userJson(context.github.user(context.state, login))) });
  }),
  R('POST', '{repo}/pulls/:id/requested_reviewers', (context, [number], request) => {
    context.github.requestReviewers(context.actor, Number(number), stringsOf(bodyOf(request).reviewers) ?? []);
    context.state = context.refresh();
    return ok(pullJson(context, pullOrThrow(context, number)), 201);
  }),
  R('DELETE', '{repo}/pulls/:id/requested_reviewers', (context, [number], request) => {
    context.github.requestReviewers(context.actor, Number(number), stringsOf(bodyOf(request).reviewers) ?? [], true);
    context.state = context.refresh();
    return ok(pullJson(context, pullOrThrow(context, number)));
  }),
  R('GET', '{repo}/pulls/:id/reviews', (context, [number], request) => {
    pullOrThrow(context, number);
    const reviews = context.state.reviews.filter(
      review => review.pullNumber === Number(number) && (review.state !== 'PENDING' || review.author === context.actor),
    );
    return list(request, reviews, review => reviewJson(context, review));
  }),
  R('POST', '{repo}/pulls/:id/reviews', (context, [number], request) => {
    const body = bodyOf(request);
    const comments = Array.isArray(body.comments)
      ? body.comments.map(raw => {
          const comment = raw as Record<string, unknown>;
          return {
            body: stringOf(comment.body) ?? '',
            line: numberOf(comment.line) ?? numberOf(comment.position),
            path: stringOf(comment.path) ?? '',
            side: stringOf(comment.side),
          };
        })
      : [];
    const review = context.github.createReview(context.actor, Number(number), {
      body: stringOf(body.body),
      comments,
      commitId: stringOf(body.commit_id),
      event: stringOf(body.event),
    });
    context.state = context.refresh();
    return ok(reviewJson(context, review));
  }),
  R('GET', '{repo}/pulls/:id/reviews/:id', (context, [number, id]) => {
    const review = context.state.reviews.find(item => item.id === Number(id) && item.pullNumber === Number(number));
    if (review === undefined) throw new FakeGitHubError(404, 'Not Found');
    return ok(reviewJson(context, review));
  }),
  R('PUT', '{repo}/pulls/:id/reviews/:id', (context, [number, id], request) =>
    ok(reviewJson(context, context.github.updateReview(context.actor, Number(number), Number(id), stringOf(bodyOf(request).body) ?? ''))),
  ),
  R('DELETE', '{repo}/pulls/:id/reviews/:id', (context, [number, id]) =>
    ok(reviewJson(context, context.github.deletePendingReview(context.actor, Number(number), Number(id)))),
  ),
  R('GET', '{repo}/pulls/:id/reviews/:id/comments', (context, [number, id], request) =>
    list(
      request,
      context.state.reviewComments.filter(comment => comment.pullNumber === Number(number) && comment.reviewId === Number(id)),
      comment => reviewCommentJson(context, comment),
    ),
  ),
  R('POST', '{repo}/pulls/:id/reviews/:id/events', (context, [number, id], request) => {
    const body = bodyOf(request);
    return ok(reviewJson(context, context.github.submitReview(context.actor, Number(number), Number(id), stringOf(body.event) ?? 'COMMENT', stringOf(body.body))));
  }),
  R('PUT', '{repo}/pulls/:id/reviews/:id/dismissals', (context, [number, id], request) =>
    ok(reviewJson(context, context.github.dismissReview(context.actor, Number(number), Number(id), stringOf(bodyOf(request).message) ?? ''))),
  ),
  R('GET', '{repo}/pulls/:id/comments', (context, [number], request) =>
    list(
      request,
      context.state.reviewComments.filter(comment => {
        if (comment.pullNumber !== Number(number)) return false;
        const review = context.state.reviews.find(item => item.id === comment.reviewId);
        return review?.state !== 'PENDING' || review.author === context.actor;
      }),
      comment => reviewCommentJson(context, comment),
    ),
  ),
  R('POST', '{repo}/pulls/:id/comments', (context, [number], request) => {
    const body = bodyOf(request);
    const comment = context.github.createReviewComment(context.actor, Number(number), {
      body: stringOf(body.body) ?? '',
      commitId: stringOf(body.commit_id),
      inReplyTo: numberOf(body.in_reply_to),
      line: numberOf(body.line),
      path: stringOf(body.path),
      side: stringOf(body.side),
    });
    return ok(reviewCommentJson(context, comment), 201);
  }),
  R('POST', '{repo}/pulls/:id/comments/:id/replies', (context, [number, id], request) => {
    const comment = context.github.createReviewComment(context.actor, Number(number), { body: stringOf(bodyOf(request).body) ?? '', inReplyTo: Number(id) });
    return ok(reviewCommentJson(context, comment), 201);
  }),

  // Commits, statuses and checks
  R('POST', '{repo}/statuses/:id', (context, [sha], request) => {
    const body = bodyOf(request);
    const status = context.github.createStatus(context.actor, sha ?? '', {
      context: stringOf(body.context),
      description: stringOf(body.description),
      state: stringOf(body.state) ?? '',
      targetUrl: stringOf(body.target_url) ?? null,
    });
    return ok(statusJson(context, status), 201);
  }),
  R('GET', '{repo}/commits/:id/status', (context, [ref]) => {
    const sha = context.github.remote.resolve(decodeURIComponent(ref ?? ''));
    if (sha === null) throw new FakeGitHubError(404, 'No commit found for SHA');
    const statuses = latestStatusesOf(context.state, sha);
    return ok({
      sha,
      state: combinedStateOf(statuses),
      statuses: statuses.map(status => statusJson(context, status)),
      total_count: statuses.length,
    });
  }),
  R('GET', '{repo}/commits/:id/statuses', (context, [ref], request) => {
    const sha = context.github.remote.resolve(decodeURIComponent(ref ?? ''));
    if (sha === null) throw new FakeGitHubError(404, 'No commit found for SHA');
    return list(request, context.state.statuses.filter(status => status.sha === sha).reverse(), status => statusJson(context, status));
  }),
  R('GET', '{repo}/commits/:id/check-runs', () => ok({ check_runs: [], total_count: 0 })),
  R('GET', '{repo}/commits/:id/check-suites', () => ok({ check_suites: [], total_count: 0 })),
  R('GET', '{repo}/commits/:id/pulls', (context, [ref]) => {
    const sha = context.github.remote.resolve(decodeURIComponent(ref ?? ''));
    return ok(
      context.state.issues
        .filter(issue => issue.pull !== undefined && issue.pull.headSha === sha)
        .map(issue => pullJson(context, issue)),
    );
  }),
  R('GET', '{repo}/commits/:id', (context, [ref]) => {
    const commit = context.github.remote.commit(decodeURIComponent(ref ?? ''));
    if (commit === null) throw new FakeGitHubError(422, `No commit found for SHA: ${ref}`);
    return ok(commitJson(context, commit));
  }),
  R('GET', '{repo}/commits', (context, _, request) => {
    const head = request.query.get('sha') ?? context.state.repository.defaultBranch;
    const commits = context.github.remote.commitsBetween(null, head, 100);
    return list(request, commits, commit => commitJson(context, commit));
  }),
  R('GET', '{repo}/compare/:rest', (context, [range]) => {
    const [base = '', head = ''] = decodeURIComponent(range ?? '').split('...');
    const remote = context.github.remote;
    const baseSha = remote.resolve(base);
    const headSha = remote.resolve(head);
    if (baseSha === null || headSha === null) throw new FakeGitHubError(404, 'Not Found');
    const mergeBase = remote.mergeBase(baseSha, headSha);
    const ahead = remote.count(`${baseSha}..${headSha}`);
    const behind = remote.count(`${headSha}..${baseSha}`);
    return ok({
      ahead_by: ahead,
      base_commit: remote.commit(baseSha) === null ? null : commitJson(context, remote.commit(baseSha) as never),
      behind_by: behind,
      commits: remote.commitsBetween(baseSha, headSha).map(commit => commitJson(context, commit)),
      files: remote.changedFiles(baseSha, headSha).map(file => ({
        additions: file.additions,
        changes: file.additions + file.deletions,
        deletions: file.deletions,
        filename: file.path,
        status: file.status,
      })),
      html_url: htmlUrlOf(context.state, `/compare/${base}...${head}`),
      merge_base_commit: mergeBase === null ? null : { sha: mergeBase },
      status: ahead === 0 && behind === 0 ? 'identical' : ahead === 0 ? 'behind' : behind === 0 ? 'ahead' : 'diverged',
      total_commits: ahead,
    });
  }),
  R('GET', '{repo}/contents/:rest', (context, [path], request) => {
    const ref = request.query.get('ref') ?? context.state.repository.defaultBranch;
    const text = context.github.remote.fileAt(ref, decodeURIComponent(path ?? ''));
    if (text === null) throw new FakeGitHubError(404, 'Not Found');
    return ok({ content: Buffer.from(text).toString('base64'), encoding: 'base64', name: path?.split('/').at(-1), path, type: 'file' });
  }),

  // Branches and refs
  R('GET', '{repo}/branches', (context, _, request) =>
    list(request, context.github.remote.branches(), branch => ({ commit: { sha: branch.sha, url: apiUrlOf(context.state, `/commits/${branch.sha}`) }, name: branch.name, protected: false })),
  ),
  R('GET', '{repo}/branches/:rest', (context, [name]) => {
    const branch = decodeURIComponent(name ?? '');
    const sha = context.github.remote.branchSha(branch);
    if (sha === null) throw new FakeGitHubError(404, 'Branch not found');
    const commit = context.github.remote.commit(sha);
    return ok({ commit: commit === null ? { sha } : commitJson(context, commit), name: branch, protected: false });
  }),
  R('GET', '{repo}/branches/:rest/protection', () => {
    throw new FakeGitHubError(404, 'Branch not protected');
  }),
  R('GET', '{repo}/git/matching-refs/:rest', (context, [prefix], request) =>
    list(request, context.github.remote.refs(decodeURIComponent(prefix ?? '')), ref => ({ node_id: '', object: { sha: ref.sha, type: 'commit', url: '' }, ref: ref.ref, url: '' })),
  ),
  R('GET', '{repo}/git/ref/:rest', (context, [name]) => {
    const ref = `refs/${decodeURIComponent(name ?? '')}`;
    const sha = context.github.remote.resolve(ref);
    if (sha === null) throw new FakeGitHubError(404, 'Not Found');
    return ok({ object: { sha, type: 'commit' }, ref });
  }),
  R('GET', '{repo}/git/refs/:rest', (context, [name]) => {
    const ref = `refs/${decodeURIComponent(name ?? '')}`;
    const sha = context.github.remote.resolve(ref);
    if (sha === null) throw new FakeGitHubError(404, 'Not Found');
    return ok({ object: { sha, type: 'commit' }, ref });
  }),
  R('POST', '{repo}/git/refs', (context, _, request) => {
    const body = bodyOf(request);
    const ref = stringOf(body.ref) ?? '';
    const sha = stringOf(body.sha) ?? '';
    if (context.github.remote.resolve(ref) !== null) throw new FakeGitHubError(422, 'Reference already exists');
    if (context.github.remote.resolve(sha) === null || !ref.startsWith('refs/')) throw new FakeGitHubError(422, 'Object does not exist');
    context.github.remote.updateRef(ref.slice('refs/'.length), sha);
    return ok({ object: { sha, type: 'commit' }, ref }, 201);
  }),
  R('PATCH', '{repo}/git/refs/:rest', (context, [name], request) => {
    const body = bodyOf(request);
    const ref = decodeURIComponent(name ?? '');
    const sha = stringOf(body.sha) ?? '';
    const current = context.github.remote.resolve(`refs/${ref}`);
    if (current === null) throw new FakeGitHubError(422, 'Reference does not exist');
    if (body.force !== true && !context.github.remote.isAncestor(current, sha)) throw new FakeGitHubError(422, 'Update is not a fast forward');
    context.github.remote.updateRef(ref, sha);
    return ok({ object: { sha, type: 'commit' }, ref: `refs/${ref}` });
  }),
  R('DELETE', '{repo}/git/refs/:rest', (context, [name]) => {
    const ref = decodeURIComponent(name ?? '');
    if (context.github.remote.resolve(`refs/${ref}`) === null) throw new FakeGitHubError(422, 'Reference does not exist');
    if (ref.startsWith('heads/')) {
      context.github.deleteBranch(context.actor, ref.slice('heads/'.length));
    } else {
      context.github.remote.deleteRef(ref);
    }
    return noContent();
  }),

  // Collaborators, Actions, search
  R('GET', '{repo}/collaborators', (context, _, request) =>
    list(request, context.state.collaborators, login => ({ ...userJson(context.github.user(context.state, login)), permissions: { admin: true, push: true } })),
  ),
  R('GET', '{repo}/collaborators/:id', (context, [login]) => {
    if (context.state.collaborators.includes(login ?? '')) return noContent();
    throw new FakeGitHubError(404, 'Not Found');
  }),
  R('GET', '{repo}/collaborators/:id/permission', (context, [login]) => ok({ permission: context.state.collaborators.includes(login ?? '') ? 'admin' : 'none', user: userJson(context.github.user(context.state, login ?? '')) })),
  R('GET', '{repo}/actions/workflows', context => ok({
    total_count: 1,
    workflows: [{ id: 1, name: 'CI', path: '.github/workflows/ci.yml', state: 'active', html_url: htmlUrlOf(context.state, '/actions') }],
  })),
  R('GET', '{repo}/actions/runs', () => ok({ total_count: 0, workflow_runs: [] })),
  R('GET', '{repo}/actions/jobs/:rest', () => {
    throw new FakeGitHubError(404, 'Not Found: GitHub Actions does not run in the fake GitHub; the simulated CI posts commit statuses.');
  }),
  R('GET', 'search/issues', (context, _, request) => {
    const matches = searchIssues(context, request.query.get('q') ?? '');
    return ok({ incomplete_results: false, items: paged(matches, request.query).map(issue => issueJson(context, issue)), total_count: matches.length });
  }),
];

/**
 * Filters issues and pull requests by a GitHub search string, for the qualifiers the repository
 * uses: `is:`, `state:`, `author:`, `label:`, `base:`, `head:`, `milestone:`, `repo:` and words in
 * the title or body.
 */
export const searchIssues = (context: RequestContext, query: string): FakeIssue[] => {
  const terms = query.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
  return sortByNewest(
    context.state.issues.filter(issue =>
      terms.every(term => {
        const negated = term.startsWith('-');
        const [rawKey = '', ...rest] = (negated ? term.slice(1) : term).split(':');
        const value = rest.join(':').replaceAll('"', '');
        const matched = ((): boolean => {
          if (rest.length === 0) {
            const word = rawKey.replaceAll('"', '').toLowerCase();
            return issue.title.toLowerCase().includes(word) || issue.body.toLowerCase().includes(word);
          }
          switch (rawKey) {
            case 'is':
              return value === 'pr' ? issue.pull !== undefined
                : value === 'issue' ? issue.pull === undefined
                : value === 'open' ? issue.state === 'open'
                : value === 'closed' ? issue.state === 'closed'
                : value === 'merged' ? issue.pull?.merged === true
                : value === 'draft' ? issue.pull?.draft === true
                : true;
            case 'type':
              return value === 'pr' ? issue.pull !== undefined : issue.pull === undefined;
            case 'state':
              return issue.state === value;
            case 'author':
              return issue.author.toLowerCase() === (value === '@me' ? context.actor : value).toLowerCase();
            case 'assignee':
              return issue.assignees.includes(value === '@me' ? context.actor : value);
            case 'label':
              return value.split(',').some(label => issue.labels.includes(label));
            case 'base':
              return issue.pull?.base === value;
            case 'head':
              return issue.pull?.head === value;
            case 'milestone': {
              const milestone = context.state.milestones.find(item => item.title === value);
              return milestone !== undefined && issue.milestone === milestone.number;
            }
            case 'review-requested':
              return issue.pull?.requestedReviewers.includes(value === '@me' ? context.actor : value) === true;
            case 'no':
              return value === 'milestone' ? issue.milestone === null : value === 'label' ? issue.labels.length === 0 : true;
            default:
              return true;
          }
        })();
        return negated ? !matched : matched;
      }),
    ),
    null,
  );
};

/**
 * Serves one REST request against the fake, returning GitHub's status and body for it.
 */
export const serveRest = (context: RequestContext, request: RestRequest): RestResponse => {
  const method = request.method.toUpperCase();
  const path = request.path.replace(/^\/+/, '').replace(/\/+$/, '');
  const owner = context.state.repository.owner.toLowerCase();
  const repoMatch = /^repos\/([^/]+)\/([^/]+)/.exec(path);
  if (repoMatch !== null && `${repoMatch[1]}/${repoMatch[2]}`.toLowerCase() !== repoSlugOf(context.state).toLowerCase()) {
    return { body: { message: `Not Found: the fake GitHub holds only ${owner}/${context.state.repository.name}` }, status: 404 };
  }
  const candidates = Routes.filter(route => route.pattern.test(path));
  const route = candidates.find(candidate => candidate.method === method);
  if (route === undefined) {
    return candidates.length === 0
      ? { body: { message: `Not Found: the fake GitHub does not serve ${method} ${path}`, documentation_url: 'fake-github/SURFACE.md' }, status: 404 }
      : { body: { message: `Method ${method} is not allowed on ${path}` }, status: 405 };
  }
  const params = (route.pattern.exec(path) ?? []).slice(1);
  try {
    return route.handler(context, params, { ...request, path });
  } catch (error) {
    if (error instanceof FakeGitHubError) {
      return { body: { documentation_url: 'https://docs.github.com/rest', message: error.message, status: String(error.status) }, status: error.status };
    }
    throw error;
  }
};

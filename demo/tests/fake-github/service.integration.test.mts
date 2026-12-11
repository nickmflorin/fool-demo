import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { FakeGitHubError } from '../../fake-github/store/service.mts';

import { FakeFixture } from './fixture.mts';

const Presenter = 'nickmflorin';
const Teammate = 'nicksfriend-ai';

let fixture: FakeFixture;

beforeEach(() => {
  fixture = FakeFixture.create();
});

afterEach(() => {
  fixture.remove();
});

const viewOf = (number: number) => {
  const state = fixture.github.read();
  return fixture.github.view(state, fixture.github.pull(state, number));
};

const openPull = (branch: string, title: string, options: { base?: string; body?: string; draft?: boolean; files?: Record<string, string>; actor?: string } = {}) => {
  fixture.commit(branch, options.files ?? { [`src/${branch.replaceAll('/', '-')}.mts`]: `export const x = '${branch}';\n` }, title, options.base ?? 'main');
  return fixture.github.createPullRequest(options.actor ?? Presenter, { base: options.base, body: options.body, draft: options.draft, head: branch, title });
};

describe('pull requests', () => {
  it('numbers issues and pull requests from one sequence and keeps refs/pull/<n>/head', () => {
    const issue = fixture.github.createIssue(Presenter, { body: 'b', title: 'An issue' });
    const pull = openPull('feat/one', 'feat: one', { body: 'Closes #1' });
    expect([issue.number, pull.number]).toEqual([1, 2]);
    expect(fixture.github.remote.resolve('refs/pull/2/head')).toBe(fixture.github.remote.branchSha('feat/one'));
  });

  it('refuses a pull request whose head has no commit beyond its base', () => {
    expect(() => fixture.github.createPullRequest(Presenter, { head: 'main', title: 't' })).toThrow(FakeGitHubError);
  });

  it('follows a push to the head branch on the next read', () => {
    const pull = openPull('feat/one', 'feat: one');
    const sha = fixture.commit('feat/one', { 'src/more.mts': 'export {};\n' }, 'more');
    expect(viewOf(pull.number).headSha).toBe(sha);
    expect(fixture.github.remote.resolve(`refs/pull/${pull.number}/head`)).toBe(sha);
  });
});

describe('merging', () => {
  it('refuses a merge pinned to a head that moved, with 409', () => {
    const pull = openPull('feat/one', 'feat: one');
    expect(() => fixture.github.merge(Presenter, pull.number, { method: 'squash', sha: '0'.repeat(40) })).toThrow(
      expect.objectContaining({ status: 409 }),
    );
  });

  it('refuses a draft with 405', () => {
    const pull = openPull('feat/one', 'feat: one', { draft: true });
    expect(() => fixture.github.merge(Presenter, pull.number, { method: 'squash' })).toThrow(expect.objectContaining({ status: 405 }));
  });

  it('squashes with the title "<title> (#n)" and closes the issues the body closes', () => {
    const issue = fixture.github.createIssue(Presenter, { title: 'Stock level' });
    const pull = openPull('feat/one', 'feat: one', { body: `Closes #${issue.number}` });
    const { sha } = fixture.github.merge(Presenter, pull.number, { method: 'squash', sha: viewOf(pull.number).headSha });
    expect(fixture.github.remote.commit(sha)?.message.split('\n')[0]).toBe(`feat: one (#${pull.number})`);
    expect(fixture.github.remote.branchSha('main')).toBe(sha);
    const state = fixture.github.read();
    expect(fixture.github.issue(state, issue.number).state).toBe('closed');
    expect(viewOf(pull.number).state).toBe('MERGED');
  });

  it('closes no issue when the base is not the default branch', () => {
    const issue = fixture.github.createIssue(Presenter, { title: 'Stock level' });
    openPull('feat/base', 'feat: base');
    const stacked = openPull('feat/top', 'feat: top', { base: 'feat/base', body: `Fixes #${issue.number}` });
    fixture.github.merge(Presenter, stacked.number, { method: 'squash' });
    expect(fixture.github.issue(fixture.github.read(), issue.number).state).toBe('open');
  });

  it('retargets a stacked pull request to main when its base merges with the branch deleted', () => {
    const base = openPull('feat/extract-stock-level', 'feat: extract');
    const stacked = openPull('feat/api-stock-level', 'feat: api', { base: 'feat/extract-stock-level' });
    fixture.github.merge(Presenter, base.number, { deleteBranch: true, method: 'squash' });
    const state = fixture.github.read();
    expect(fixture.github.pull(state, stacked.number).pull.base).toBe('main');
    expect(fixture.github.pull(state, stacked.number).state).toBe('open');
    expect(fixture.github.remote.branchSha('feat/extract-stock-level')).toBeNull();
  });
});

describe('derived fields', () => {
  it('reports DRAFT, BLOCKED, UNSTABLE-free CLEAN and DIRTY merge states', () => {
    const draft = openPull('feat/draft', 'feat: draft', { draft: true });
    expect(viewOf(draft.number).mergeStateStatus).toBe('DRAFT');

    const pull = openPull('feat/one', 'feat: one');
    expect(viewOf(pull.number).mergeStateStatus).toBe('BLOCKED');
    const sha = viewOf(pull.number).headSha;
    fixture.github.createStatus('github-actions', sha, { context: 'ci-success', state: 'pending' });
    expect(viewOf(pull.number).rollup.state).toBe('PENDING');
    expect(viewOf(pull.number).mergeStateStatus).toBe('BLOCKED');
    fixture.github.createStatus('github-actions', sha, { context: 'ci-success', state: 'success' });
    expect(viewOf(pull.number).rollup.state).toBe('SUCCESS');
    expect(viewOf(pull.number).mergeStateStatus).toBe('CLEAN');

    const conflicting = openPull('feat/conflict', 'feat: conflict', { files: { 'src/stock.mts': 'export const a = 10;\nexport const b = 2;\nexport const c = 3;\n' } });
    fixture.commit('main', { 'src/stock.mts': 'export const a = 20;\nexport const b = 2;\nexport const c = 3;\n' }, 'main moves');
    expect(viewOf(conflicting.number).mergeable).toBe('CONFLICTING');
    expect(viewOf(conflicting.number).mergeStateStatus).toBe('DIRTY');
  });

  it('keeps APPROVED through a later comment review, and lets a change request win', () => {
    const pull = openPull('feat/one', 'feat: one');
    fixture.github.createReview(Teammate, pull.number, { body: '', event: 'APPROVE' });
    fixture.github.createReview(Teammate, pull.number, { body: 'one more thought', event: 'COMMENT' });
    expect(viewOf(pull.number).reviewDecision).toBe('APPROVED');
    fixture.github.createReview(Teammate, pull.number, { body: 'please fix', event: 'REQUEST_CHANGES' });
    expect(viewOf(pull.number).reviewDecision).toBe('CHANGES_REQUESTED');
  });

  it('refuses an approval of your own pull request', () => {
    const pull = openPull('feat/one', 'feat: one');
    expect(() => fixture.github.createReview(Presenter, pull.number, { event: 'APPROVE' })).toThrow(expect.objectContaining({ status: 422 }));
  });
});

describe('review threads', () => {
  it('threads a reply under its root comment and resolves and unresolves the thread', () => {
    const pull = openPull('feat/one', 'feat: one');
    const review = fixture.github.createReview(Teammate, pull.number, {
      body: 'notes',
      comments: [{ body: 'rename this', line: 1, path: 'src/feat-one.mts' }],
      event: 'COMMENT',
    });
    const state = fixture.github.read();
    const root = state.reviewComments.find(comment => comment.reviewId === review.id);
    expect(root).toBeDefined();
    const reply = fixture.github.createReviewComment(Presenter, pull.number, { body: 'done', inReplyTo: root?.id });
    expect(reply.threadId).toBe(root?.threadId);
    expect(reply.inReplyTo).toBe(root?.id);

    expect(fixture.github.setThreadResolved(Presenter, reply.threadId, true).resolved).toBe(true);
    expect(fixture.github.setThreadResolved(Presenter, reply.threadId, false).resolved).toBe(false);
  });

  it('shows a pending review to its author alone', () => {
    const pull = openPull('feat/one', 'feat: one');
    fixture.github.createReview(Teammate, pull.number, { body: 'draft notes' });
    const asTeammate = JSON.parse(fixture.gh(Teammate, 'api', `repos/nickmflorin/fool-demo/pulls/${pull.number}/reviews`).stdout) as { state: string }[];
    const asPresenter = JSON.parse(fixture.gh(Presenter, 'api', `repos/nickmflorin/fool-demo/pulls/${pull.number}/reviews`).stdout) as { state: string }[];
    expect(asTeammate.map(review => review.state)).toEqual(['PENDING']);
    expect(asPresenter).toEqual([]);
  });
});

describe('the gh stand-in', () => {
  it('serves gh pr view --json and gh pr checks exit codes', () => {
    const pull = openPull('feat/one', 'feat: one');
    const sha = viewOf(pull.number).headSha;
    fixture.github.createStatus('github-actions', sha, { context: 'ci-success', state: 'pending' });
    expect(fixture.gh(Presenter, 'pr', 'checks', String(pull.number)).status).toBe(8);
    fixture.github.createStatus('github-actions', sha, { context: 'ci-success', state: 'failure' });
    expect(fixture.gh(Presenter, 'pr', 'checks', String(pull.number)).status).toBe(1);
    const view = fixture.gh(Presenter, 'pr', 'view', String(pull.number), '--json', 'number,state,headRefName,mergeStateStatus', '--jq', '.headRefName');
    expect(view.stdout.trim()).toBe('feat/one');
    expect(fixture.gh(Presenter, 'pr', 'view', String(pull.number), '--json', 'noSuchField').stderr).toContain('Unknown JSON field');
  });

  it('answers GraphQL review threads with resolution and pagination', () => {
    const pull = openPull('feat/one', 'feat: one');
    fixture.github.createReview(Teammate, pull.number, {
      body: 'notes',
      comments: [
        { body: 'a', line: 1, path: 'src/feat-one.mts' },
        { body: 'b', line: 1, path: 'src/feat-one.mts' },
      ],
      event: 'COMMENT',
    });
    const query = `query($endCursor: String) { repository(owner: "nickmflorin", name: "fool-demo") { pullRequest(number: ${pull.number}) {
      reviewThreads(first: 1, after: $endCursor) { nodes { id isResolved comments(first: 5) { nodes { body author { login } } } } pageInfo { hasNextPage endCursor } } } } }`;
    const result = fixture.gh(Presenter, 'api', 'graphql', '--paginate', '-f', `query=${query}`, '--jq', '.data.repository.pullRequest.reviewThreads.nodes[].comments.nodes[0].body');
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split('\n')).toEqual(['a', 'b']);
  });

  it('serves a pull request without issue-only fields, and review comments with a hunk and an association', () => {
    const pull = openPull('feat/one', 'feat: one');
    fixture.github.createReview(Teammate, pull.number, { body: 'notes', comments: [{ body: 'a', line: 1, path: 'src/feat-one.mts' }], event: 'COMMENT' });
    const rest = JSON.parse(fixture.gh(Presenter, 'api', `repos/nickmflorin/fool-demo/pulls/${pull.number}`).stdout) as Record<string, unknown>;
    expect(rest).not.toHaveProperty('pull_request');
    expect(rest).not.toHaveProperty('repository_url');
    expect(rest.author_association).toBe('OWNER');
    const comments = JSON.parse(fixture.gh(Presenter, 'api', `repos/nickmflorin/fool-demo/pulls/${pull.number}/comments`).stdout) as Record<string, unknown>[];
    expect(comments[0]?.author_association).toBe('COLLABORATOR');
    expect(comments[0]?.diff_hunk).toBe("@@ -1,1 +1,1 @@\n export const x = 'feat/one';");
  });

  it('logs an unimplemented command as a gap and fails it', () => {
    const result = fixture.gh(Presenter, 'gist', 'list');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('not implemented by the fake GitHub');
  });
});

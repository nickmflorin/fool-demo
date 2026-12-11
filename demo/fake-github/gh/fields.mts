import type { RequestContext } from '../api/context.mts';
import type { FakeIssue, FakeStatus } from '../store/types.mts';

import { htmlUrlOf } from '../api/context.mts';

/**
 * The `--json` fields of `gh pr view`, `gh pr list`, `gh issue view` and `gh pr checks`, built the
 * way `gh` builds them from GitHub's GraphQL API.
 */

type Fields = Record<string, () => unknown>;

const author = (context: RequestContext, login: null | string): unknown => {
  if (login === null) return null;
  const user = context.github.user(context.state, login);
  return { id: `U_${user.login}`, is_bot: user.type === 'Bot', login: user.login, name: user.name };
};

const labels = (context: RequestContext, issue: FakeIssue): unknown =>
  issue.labels.map(name => {
    const label = context.state.labels.find(item => item.name === name);
    return { color: label?.color ?? 'ededed', description: label?.description ?? '', id: `LA_${label?.id ?? 0}`, name };
  });

const milestone = (context: RequestContext, issue: FakeIssue): unknown => {
  const found = context.state.milestones.find(item => item.number === issue.milestone);
  return found === undefined ? null : { description: found.description, dueOn: null, number: found.number, title: found.title };
};

const comments = (context: RequestContext, issue: FakeIssue): unknown =>
  context.state.comments
    .filter(comment => comment.issueNumber === issue.number)
    .map(comment => ({
      author: author(context, comment.author),
      authorAssociation: 'OWNER',
      body: comment.body,
      createdAt: comment.createdAt,
      id: `IC_${comment.id}`,
      includesCreatedEdit: false,
      isMinimized: comment.minimized,
      minimizedReason: '',
      reactionGroups: [],
      url: htmlUrlOf(context.state, `/pull/${issue.number}#issuecomment-${comment.id}`),
      viewerDidAuthor: comment.author === context.actor,
    }));

const issueFields = (context: RequestContext, issue: FakeIssue): Fields => ({
  assignees: () => issue.assignees.map(login => author(context, login)),
  author: () => author(context, issue.author),
  body: () => issue.body,
  closed: () => issue.state === 'closed',
  closedAt: () => issue.closedAt,
  comments: () => comments(context, issue),
  createdAt: () => issue.createdAt,
  id: () => (issue.pull === undefined ? `I_${issue.number}` : `PR_${issue.number}`),
  labels: () => labels(context, issue),
  milestone: () => milestone(context, issue),
  number: () => issue.number,
  projectCards: () => [],
  projectItems: () => [],
  reactionGroups: () => [],
  state: () => issue.state.toUpperCase(),
  stateReason: () => (issue.stateReason ?? '').toUpperCase(),
  title: () => issue.title,
  updatedAt: () => issue.updatedAt,
  url: () => htmlUrlOf(context.state, `/${issue.pull === undefined ? 'issues' : 'pull'}/${issue.number}`),
});

export const statusContextJson = (status: FakeStatus): Record<string, unknown> => ({
  __typename: 'StatusContext',
  context: status.context,
  description: status.description,
  startedAt: status.createdAt,
  state: status.state.toUpperCase(),
  targetUrl: status.targetUrl ?? '',
});

const pullFields = (context: RequestContext, issue: FakeIssue): Fields => {
  const pull = issue.pull;
  if (pull === undefined) return issueFields(context, issue);
  let cached: ReturnType<typeof context.github.view> | undefined;
  const view = () => (cached ??= context.github.view(context.state, issue));
  let cachedFiles: ReturnType<typeof context.github.remote.changedFiles> | undefined;
  const files = () => {
    if (cachedFiles !== undefined) return cachedFiles;
    const current = view();
    cachedFiles = current.baseSha === null ? [] : context.github.remote.changedFiles(current.baseSha, current.headSha);
    return cachedFiles;
  };
  const reviewJson = (review: (typeof context.state.reviews)[number]) => ({
    author: author(context, review.author),
    authorAssociation: 'OWNER',
    body: review.body,
    commit: { oid: review.commitId },
    id: `PRR_${review.id}`,
    includesCreatedEdit: false,
    reactionGroups: [],
    state: review.state,
    submittedAt: review.submittedAt,
  });
  return {
    ...issueFields(context, issue),
    additions: () => files().reduce((sum, file) => sum + file.additions, 0),
    autoMergeRequest: () => null,
    baseRefName: () => pull.base,
    baseRefOid: () => view().baseSha,
    changedFiles: () => files().length,
    closingIssuesReferences: () =>
      view().closingIssues.map(item => ({
        id: `I_${item.number}`,
        number: item.number,
        repository: { id: 'R_fake', name: context.state.repository.name, owner: { id: '', login: context.state.repository.owner } },
        url: htmlUrlOf(context.state, `/issues/${item.number}`),
      })),
    commits: () =>
      view().commits.map(commit => ({
        authoredDate: commit.date,
        authors: [{ email: commit.authorEmail, id: '', login: '', name: commit.authorName }],
        committedDate: commit.date,
        messageBody: commit.message.split('\n').slice(2).join('\n'),
        messageHeadline: commit.message.split('\n')[0] ?? '',
        oid: commit.sha,
      })),
    deletions: () => files().reduce((sum, file) => sum + file.deletions, 0),
    files: () => files().map(file => ({ additions: file.additions, changeType: file.status.toUpperCase(), deletions: file.deletions, path: file.path })),
    fullDatabaseId: () => String(issue.id),
    headRefName: () => pull.head,
    headRefOid: () => view().headSha,
    headRepository: () => ({ id: 'R_fake', name: context.state.repository.name }),
    headRepositoryOwner: () => ({ id: `U_${context.state.repository.owner}`, login: context.state.repository.owner }),
    isCrossRepository: () => false,
    isDraft: () => pull.draft,
    latestReviews: () => context.github.latestReviewsOf(context.state, issue.number).map(reviewJson),
    maintainerCanModify: () => false,
    mergeCommit: () => (pull.mergeCommitSha === null ? null : { oid: pull.mergeCommitSha }),
    mergeStateStatus: () => view().mergeStateStatus,
    mergeable: () => view().mergeable,
    mergedAt: () => pull.mergedAt,
    mergedBy: () => author(context, pull.mergedBy),
    potentialMergeCommit: () => null,
    reviewDecision: () => view().reviewDecision ?? '',
    reviewRequests: () => pull.requestedReviewers.map(login => ({ __typename: 'User', login, name: login })),
    reviews: () =>
      context.state.reviews
        .filter(review => review.pullNumber === issue.number && (review.state !== 'PENDING' || review.author === context.actor))
        .map(reviewJson),
    state: () => view().state,
    statusCheckRollup: () => view().rollup.contexts.map(statusContextJson),
  };
};

/**
 * Returns the requested `--json` fields of an issue or a pull request, or the names that are not
 * fields of it.
 */
export const pickFields = (
  context: RequestContext,
  issue: FakeIssue,
  names: readonly string[],
): { readonly unknown: readonly string[] } | { readonly value: Record<string, unknown> } => {
  const fields = issue.pull === undefined ? issueFields(context, issue) : pullFields(context, issue);
  const unknown = names.filter(name => !(name in fields));
  if (unknown.length > 0) return { unknown };
  return { value: Object.fromEntries(names.map(name => [name, fields[name]?.()])) };
};

export const availableFields = (context: RequestContext, issue: FakeIssue): readonly string[] =>
  Object.keys(issue.pull === undefined ? issueFields(context, issue) : pullFields(context, issue)).sort();

export type CheckBucket = 'cancel' | 'fail' | 'pass' | 'pending' | 'skipping';

export const bucketOf = (state: FakeStatus['state']): CheckBucket =>
  state === 'success' ? 'pass' : state === 'pending' ? 'pending' : 'fail';

export const checkJson = (status: FakeStatus): Record<string, unknown> => ({
  bucket: bucketOf(status.state),
  completedAt: status.state === 'pending' ? '0001-01-01T00:00:00Z' : status.createdAt,
  description: status.description,
  event: '',
  link: status.targetUrl ?? '',
  name: status.context,
  startedAt: status.createdAt,
  state: status.state.toUpperCase(),
  workflow: '',
});

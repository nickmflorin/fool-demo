import type { RequestContext } from './context.mts';
import type { RemoteCommit } from '../store/remote.mts';
import type { FakeComment, FakeIssue, FakeReview, FakeReviewComment, FakeStatus, FakeUser } from '../store/types.mts';

import { apiUrlOf, htmlUrlOf } from './context.mts';

/**
 * The REST shapes the fake returns, each with the fields GitHub's own response carries that the
 * repository's readers and schemas look at.
 */

export const userJson = (user: FakeUser): Record<string, unknown> => ({
  avatar_url: '',
  html_url: `https://github.com/${user.login}`,
  id: user.id,
  login: user.login,
  name: user.name,
  node_id: `U_${user.login}`,
  site_admin: false,
  type: user.type,
});

export const userOf = (context: RequestContext, login: null | string): null | Record<string, unknown> =>
  login === null ? null : userJson(context.github.user(context.state, login));

export const labelJson = (context: RequestContext, name: string): Record<string, unknown> => {
  const label = context.state.labels.find(item => item.name.toLowerCase() === name.toLowerCase());
  return { color: label?.color ?? 'ededed', default: false, description: label?.description ?? '', id: label?.id ?? 0, name, node_id: `LA_${label?.id ?? 0}` };
};

export const milestoneJson = (context: RequestContext, number: null | number): null | Record<string, unknown> => {
  if (number === null) return null;
  const milestone = context.state.milestones.find(item => item.number === number);
  if (milestone === undefined) return null;
  const issues = context.state.issues.filter(issue => issue.milestone === number);
  return {
    closed_issues: issues.filter(issue => issue.state === 'closed').length,
    description: milestone.description,
    html_url: htmlUrlOf(context.state, `/milestone/${number}`),
    id: milestone.id,
    node_id: `MI_${number}`,
    number,
    open_issues: issues.filter(issue => issue.state === 'open').length,
    state: milestone.state,
    title: milestone.title,
  };
};

/**
 * Returns GitHub's `author_association` for a login: the repository's owner, a collaborator, or none.
 */
export const associationOf = (context: RequestContext, login: string): string =>
  login === context.state.repository.owner ? 'OWNER' : context.state.collaborators.includes(login) ? 'COLLABORATOR' : 'NONE';

/**
 * Returns the diff hunk GitHub attaches to a review comment: the commented file's lines up to the
 * commented one, at the comment's commit. An approximation of the real hunk, which starts at the
 * diff's own hunk header.
 */
const diffHunkOf = (context: RequestContext, comment: FakeReviewComment): string => {
  if (comment.line === null) return '';
  const text = context.github.remote.fileAt(comment.commitId, comment.path);
  if (text === null) return '';
  const start = Math.max(1, comment.line - 3);
  const lines = text.split('\n').slice(start - 1, comment.line);
  return [`@@ -${start},${lines.length} +${start},${lines.length} @@`, ...lines.map(line => ` ${line}`)].join('\n');
};

export const issueJson = (context: RequestContext, issue: FakeIssue): Record<string, unknown> => ({
  assignees: issue.assignees.map(login => userOf(context, login)),
  author_association: associationOf(context, issue.author),
  body: issue.body,
  closed_at: issue.closedAt,
  comments: context.state.comments.filter(comment => comment.issueNumber === issue.number).length,
  created_at: issue.createdAt,
  html_url: htmlUrlOf(context.state, `/${issue.pull === undefined ? 'issues' : 'pull'}/${issue.number}`),
  id: issue.id,
  labels: issue.labels.map(name => labelJson(context, name)),
  milestone: milestoneJson(context, issue.milestone),
  node_id: issue.pull === undefined ? `I_${issue.number}` : `PR_${issue.number}`,
  number: issue.number,
  ...(issue.pull === undefined
    ? {}
    : {
        pull_request: {
          html_url: htmlUrlOf(context.state, `/pull/${issue.number}`),
          merged_at: issue.pull.mergedAt,
          url: apiUrlOf(context.state, `/pulls/${issue.number}`),
        },
      }),
  repository_url: apiUrlOf(context.state),
  state: issue.state,
  state_reason: issue.stateReason,
  title: issue.title,
  updated_at: issue.updatedAt,
  url: apiUrlOf(context.state, `/issues/${issue.number}`),
  user: userOf(context, issue.author),
});

const refJson = (context: RequestContext, branch: string, sha: null | string): Record<string, unknown> => ({
  label: `${context.state.repository.owner}:${branch}`,
  ref: branch,
  repo: repositoryJson(context),
  sha,
  user: userOf(context, context.state.repository.owner),
});

export const repositoryJson = (context: RequestContext): Record<string, unknown> => ({
  allow_merge_commit: true,
  allow_rebase_merge: true,
  allow_squash_merge: true,
  clone_url: `https://github.com/${context.state.repository.owner}/${context.state.repository.name}.git`,
  default_branch: context.state.repository.defaultBranch,
  delete_branch_on_merge: false,
  full_name: `${context.state.repository.owner}/${context.state.repository.name}`,
  html_url: htmlUrlOf(context.state),
  id: context.state.repository.id,
  name: context.state.repository.name,
  node_id: 'R_fake',
  owner: userOf(context, context.state.repository.owner),
  permissions: { admin: true, maintain: true, pull: true, push: true, triage: true },
  private: false,
  ssh_url: `git@github.com:${context.state.repository.owner}/${context.state.repository.name}.git`,
  url: apiUrlOf(context.state),
  visibility: 'public',
});

export const pullJson = (context: RequestContext, issue: FakeIssue): Record<string, unknown> => {
  const view = context.github.view(context.state, issue);
  const pull = issue.pull;
  if (pull === undefined) throw new Error('not a pull request');
  const files = view.baseSha === null ? [] : context.github.remote.changedFiles(view.baseSha, view.headSha);
  // The pulls endpoint carries none of the issue-only fields.
  const { pull_request: _pullRequest, repository_url: _repositoryUrl, state_reason: _stateReason, ...shared } = issueJson(context, issue);
  return {
    ...shared,
    additions: files.reduce((sum, file) => sum + file.additions, 0),
    base: refJson(context, pull.base, view.baseSha),
    changed_files: files.length,
    commits: view.commits.length,
    deletions: files.reduce((sum, file) => sum + file.deletions, 0),
    diff_url: htmlUrlOf(context.state, `/pull/${issue.number}.diff`),
    draft: pull.draft,
    head: refJson(context, pull.head, view.headSha),
    html_url: htmlUrlOf(context.state, `/pull/${issue.number}`),
    maintainer_can_modify: false,
    merge_commit_sha: pull.mergeCommitSha,
    mergeable: view.mergeable === 'UNKNOWN' ? null : view.mergeable === 'MERGEABLE',
    mergeable_state: view.mergeStateStatus.toLowerCase(),
    merged: pull.merged,
    merged_at: pull.mergedAt,
    merged_by: userOf(context, pull.mergedBy),
    requested_reviewers: pull.requestedReviewers.map(login => userOf(context, login)),
    requested_teams: [],
    review_comments: context.state.reviewComments.filter(comment => comment.pullNumber === issue.number).length,
    url: apiUrlOf(context.state, `/pulls/${issue.number}`),
  };
};

export const commentJson = (context: RequestContext, comment: FakeComment): Record<string, unknown> => ({
  author_association: associationOf(context, comment.author),
  body: comment.body,
  created_at: comment.createdAt,
  html_url: htmlUrlOf(context.state, `/pull/${comment.issueNumber}#issuecomment-${comment.id}`),
  id: comment.id,
  issue_url: apiUrlOf(context.state, `/issues/${comment.issueNumber}`),
  node_id: `IC_${comment.id}`,
  updated_at: comment.updatedAt,
  url: apiUrlOf(context.state, `/issues/comments/${comment.id}`),
  user: userOf(context, comment.author),
});

export const reviewJson = (context: RequestContext, review: FakeReview): Record<string, unknown> => ({
  author_association: associationOf(context, review.author),
  body: review.body,
  commit_id: review.commitId,
  html_url: htmlUrlOf(context.state, `/pull/${review.pullNumber}#pullrequestreview-${review.id}`),
  id: review.id,
  node_id: `PRR_${review.id}`,
  pull_request_url: apiUrlOf(context.state, `/pulls/${review.pullNumber}`),
  state: review.state,
  ...(review.submittedAt === null ? {} : { submitted_at: review.submittedAt }),
  user: userOf(context, review.author),
});

export const reviewCommentJson = (context: RequestContext, comment: FakeReviewComment): Record<string, unknown> => ({
  author_association: associationOf(context, comment.author),
  body: comment.body,
  commit_id: comment.commitId,
  created_at: comment.createdAt,
  diff_hunk: diffHunkOf(context, comment),
  html_url: htmlUrlOf(context.state, `/pull/${comment.pullNumber}#discussion_r${comment.id}`),
  id: comment.id,
  ...(comment.inReplyTo === null ? {} : { in_reply_to_id: comment.inReplyTo }),
  line: comment.line,
  node_id: `PRRC_${comment.id}`,
  original_commit_id: comment.commitId,
  original_line: comment.line,
  path: comment.path,
  pull_request_review_id: comment.reviewId,
  pull_request_url: apiUrlOf(context.state, `/pulls/${comment.pullNumber}`),
  side: comment.side,
  subject_type: 'line',
  updated_at: comment.updatedAt,
  url: apiUrlOf(context.state, `/pulls/comments/${comment.id}`),
  user: userOf(context, comment.author),
});

export const statusJson = (context: RequestContext, status: FakeStatus): Record<string, unknown> => ({
  context: status.context,
  created_at: status.createdAt,
  creator: userOf(context, status.creator),
  description: status.description,
  id: status.id,
  node_id: `SC_${status.id}`,
  state: status.state,
  target_url: status.targetUrl,
  updated_at: status.createdAt,
  url: apiUrlOf(context.state, `/statuses/${status.sha}`),
});

export const commitJson = (context: RequestContext, commit: RemoteCommit): Record<string, unknown> => ({
  author: null,
  commit: {
    author: { date: commit.date, email: commit.authorEmail, name: commit.authorName },
    committer: { date: commit.date, email: commit.authorEmail, name: commit.authorName },
    message: commit.message,
  },
  committer: null,
  html_url: htmlUrlOf(context.state, `/commit/${commit.sha}`),
  node_id: `C_${commit.sha}`,
  parents: commit.parents.map(sha => ({ sha, url: apiUrlOf(context.state, `/commits/${sha}`) })),
  sha: commit.sha,
  url: apiUrlOf(context.state, `/commits/${commit.sha}`),
});

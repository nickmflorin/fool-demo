/**
 * The shape of the fake GitHub's state file: one repository's issues, pull requests, reviews,
 * comments, statuses and users, with the event log. Branches, tags and commits are not here: they
 * live in the bare git repository that stands in for the remote, and the store reads them from it.
 */

export type IssueState = 'closed' | 'open';

export type ReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';

export type StatusState = 'error' | 'failure' | 'pending' | 'success';

export interface FakeUser {
  readonly id: number;
  readonly login: string;
  readonly name: string;
  readonly type: 'Bot' | 'User';
}

export interface FakeLabel {
  readonly color: string;
  readonly description: string;
  readonly id: number;
  readonly name: string;
}

export interface FakeMilestone {
  readonly description: string;
  readonly id: number;
  readonly number: number;
  state: IssueState;
  readonly title: string;
}

export interface FakePullFields {
  base: string;
  draft: boolean;
  readonly head: string;
  /**
   * The head commit as last seen in the remote: kept so a pull request whose branch was deleted
   * still names its head.
   */
  headSha: string;
  mergeCommitSha: null | string;
  merged: boolean;
  mergedAt: null | string;
  mergedBy: null | string;
  requestedReviewers: string[];
}

export interface FakeIssue {
  assignees: string[];
  readonly author: string;
  body: string;
  closedAt: null | string;
  readonly createdAt: string;
  readonly id: number;
  labels: string[];
  milestone: null | number;
  readonly number: number;
  /**
   * Present on a pull request, absent on a plain issue: on GitHub every pull request is an issue.
   */
  readonly pull?: FakePullFields;
  state: IssueState;
  stateReason: null | string;
  title: string;
  updatedAt: string;
}

export interface FakeComment {
  readonly author: string;
  body: string;
  readonly createdAt: string;
  readonly id: number;
  readonly issueNumber: number;
  minimized: boolean;
  updatedAt: string;
}

export interface FakeReview {
  readonly author: string;
  body: string;
  readonly commitId: string;
  readonly id: number;
  readonly pullNumber: number;
  state: ReviewState;
  submittedAt: null | string;
}

export interface FakeReviewComment {
  readonly author: string;
  body: string;
  readonly commitId: string;
  readonly createdAt: string;
  readonly id: number;
  readonly inReplyTo: null | number;
  readonly line: null | number;
  readonly path: string;
  readonly pullNumber: number;
  readonly reviewId: null | number;
  readonly side: 'LEFT' | 'RIGHT';
  readonly threadId: number;
  updatedAt: string;
}

export interface FakeThread {
  readonly id: number;
  readonly pullNumber: number;
  resolved: boolean;
  resolvedBy: null | string;
  readonly rootCommentId: number;
}

export interface FakeStatus {
  readonly context: string;
  readonly createdAt: string;
  readonly creator: string;
  readonly description: string;
  readonly id: number;
  readonly sha: string;
  readonly state: StatusState;
  readonly targetUrl: null | string;
}

export interface FakeEvent {
  readonly actor: string;
  readonly at: string;
  readonly detail: Readonly<Record<string, unknown>>;
  readonly kind: string;
  readonly seq: number;
}

export interface FakeSettings {
  /**
   * The approvals the default branch requires, as its protection would; 0 leaves `reviewDecision`
   * null, as GitHub does on a branch with no review rule.
   */
  requiredApprovals: number;
  /**
   * The status contexts the default branch requires before a merge.
   */
  requiredChecks: string[];
}

export interface FakeState {
  collaborators: string[];
  comments: FakeComment[];
  events: FakeEvent[];
  issues: FakeIssue[];
  labels: FakeLabel[];
  milestones: FakeMilestone[];
  nextId: number;
  nextNumber: number;
  readonly repository: {
    readonly defaultBranch: string;
    readonly id: number;
    readonly name: string;
    readonly owner: string;
  };
  reviewComments: FakeReviewComment[];
  reviews: FakeReview[];
  settings: FakeSettings;
  statuses: FakeStatus[];
  threads: FakeThread[];
  users: FakeUser[];
  version: 1;
}

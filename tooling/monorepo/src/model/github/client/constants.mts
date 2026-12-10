/**
 * Defines the codes Node gives a command that could not be started, so a write run through it never
 * reached GitHub.
 *
 * Node reports a start failure and a kill by the timeout or the output ceiling alike, with no exit
 * status, and only a start failure is known not to have reached GitHub.
 */
export const NotStartedErrorCode = Object.freeze({
  ExecutableMissing: 'ENOENT',
  PermissionDenied: 'EACCES',
} as const);

export type NotStartedErrorCode = (typeof NotStartedErrorCode)[keyof typeof NotStartedErrorCode];

/**
 * Defines the HTTP status GitHub answers with for a resource that does not exist.
 *
 * Of the ways a read of a posted comment can fail, only this status means the posted write is gone.
 */
export const NotFoundHttpStatus = 404;

/**
 * Defines the states the GitHub client reports a pull request in, in GitHub's own spelling.
 */
export const GitHubPullRequestState = Object.freeze({
  Closed: 'closed',
  Merged: 'merged',
  Open: 'open',
} as const);

export type GitHubPullRequestState =
  (typeof GitHubPullRequestState)[keyof typeof GitHubPullRequestState];

/**
 * Defines the states GitHub gives a pull request review.
 *
 * The values are spelled as GitHub's API spells a review's state.
 */
export const ReviewStateName = Object.freeze({
  Approved: 'APPROVED',
  ChangesRequested: 'CHANGES_REQUESTED',
  Commented: 'COMMENTED',
  Dismissed: 'DISMISSED',
  Pending: 'PENDING',
} as const);

export type ReviewStateName = (typeof ReviewStateName)[keyof typeof ReviewStateName];

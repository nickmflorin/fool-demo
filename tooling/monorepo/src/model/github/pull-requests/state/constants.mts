/**
 * Defines the GitHub reads a pull request's state is built from.
 */
export const PullRequestStateRead = Object.freeze({
  ReviewThreads: 'review-threads',
  Status: 'status',
} as const);

export type PullRequestStateRead = (typeof PullRequestStateRead)[keyof typeof PullRequestStateRead];

/**
 * Defines the words a failed read's message names each {@link PullRequestStateRead} by.
 */
export const PullRequestStateReadWords = {
  [PullRequestStateRead.ReviewThreads]: 'review threads',
  [PullRequestStateRead.Status]: 'status',
} as const satisfies Record<PullRequestStateRead, string>;

/**
 * Defines the ways a checkout's origin remote fails to name the GitHub repository a read of the
 * states needs.
 */
export const OriginRemoteDefect = Object.freeze({
  Missing: 'missing',
  NotGitHub: 'not-github',
} as const);

export type OriginRemoteDefect = (typeof OriginRemoteDefect)[keyof typeof OriginRemoteDefect];

/**
 * Defines the message an {@link OriginRemoteError} reports for each {@link OriginRemoteDefect}.
 */
export const OriginRemoteDefectMessages = {
  [OriginRemoteDefect.Missing]: 'The checkout has no origin remote.',
  [OriginRemoteDefect.NotGitHub]: 'The origin remote does not name a GitHub repository.',
} as const satisfies Record<OriginRemoteDefect, string>;

/**
 * Defines the words a state's report shows a yes-or-no fact of the worktree in.
 */
export const FlagWords = {
  false: 'no',
  true: 'yes',
} as const satisfies Record<`${boolean}`, string>;

/**
 * Defines the words a state's report shows whether the pull request is a draft in.
 */
export const DraftWords = {
  false: 'ready',
  true: 'draft',
} as const satisfies Record<`${boolean}`, string>;

/**
 * Defines the word a state's report shows in place of an absent worktree, owner or list of
 * sessions.
 */
export const AbsentWord = 'none';

/**
 * Defines the word a state's report shows in place of a count that git could not read.
 */
export const UnreadWord = 'unknown';

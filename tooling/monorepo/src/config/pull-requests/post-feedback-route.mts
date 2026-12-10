/**
 * Defines the workspace and the script name the `pr-feedback` route runs as.
 */
export const PostFeedbackRoute = Object.freeze({
  script: 'pr-feedback',
  workspace: '@tooling/agents',
} as const);

/**
 * Defines the flags of the `pr-feedback` script that take a value.
 */
export const PostFeedbackValueFlag = Object.freeze({
  Answers: '--answers',
  BatchFile: '--batch-file',
  Body: '--body',
  BodyFile: '--body-file',
  Comment: '--comment',
  Kind: '--kind',
  PullRequest: '--pull-request',
  Repository: '--repository',
  Review: '--review',
} as const);

/**
 * Defines one flag of the `pr-feedback` script that takes a value.
 */
export type PostFeedbackValueFlag =
  (typeof PostFeedbackValueFlag)[keyof typeof PostFeedbackValueFlag];

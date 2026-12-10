/**
 * Defines the routes a refusal names for answering the feedback that holds a merge.
 */
export const ReplyRoute =
  'Reply on every item (fixed, deferred, or declined with a reason) through the ' +
  '`pr-addressing` skill, or through `pr-feedback` for a single reply, then merge.';

/**
 * Defines the reason a refusal gives where the pull request or its feedback could not be read.
 */
export const UnreadRoute =
  'A merge cannot be undone, so a pull request whose feedback was not read is not a clear one.';

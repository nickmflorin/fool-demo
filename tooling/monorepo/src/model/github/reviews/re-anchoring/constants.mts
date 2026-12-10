/**
 * Defines how a review anchor fares between two revisions of a pull request.
 */
export const ReAnchorScore = Object.freeze({
  Holds: 'holds',
  Moved: 'moved',
  Outdated: 'outdated',
} as const);

export type ReAnchorScore = (typeof ReAnchorScore)[keyof typeof ReAnchorScore];

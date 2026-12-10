/**
 * Defines the result of reviewing one head of a pull request.
 */
export const Outcome = Object.freeze({
  Changes: 'changes',
  Clean: 'clean',
  Unreviewed: 'unreviewed',
} as const);

export type Outcome = (typeof Outcome)[keyof typeof Outcome];

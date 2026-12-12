import type { Pace } from './types.mts';

/**
 * Defines the default pace in real seconds, as a team works: an issue takes eight to fifteen
 * minutes, a review four to six with its workers running at once, and a CI run about five.
 */
export const DefaultPace: Pace = {
  check: 8,
  ciStep: 45,
  codeWrite: 230,
  fix: 60,
  gitOp: 30,
  handStep: 120,
  pickup: 240,
  postHold: 60,
  read: 60,
  reviewStage: 20,
  reviewWorker: 210,
  ruleRead: 8,
};

export const paceOf = (overrides: Partial<Pace> | undefined): Pace => ({
  ...DefaultPace,
  ...overrides,
});

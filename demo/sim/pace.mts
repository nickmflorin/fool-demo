import type { Pace } from './types.mts';

/**
 * Defines the default pace: fast through code, slow through a review's fan-out, and a held
 * pause once a review posts.
 */
export const DefaultPace: Pace = {
  check: 0.9,
  ciStep: 1.35,
  codeWrite: 1.5,
  gitOp: 1.0,
  handStep: 4.0,
  postHold: 4.5,
  read: 2.2,
  reviewStage: 1.8,
  reviewWorker: 8.5,
  ruleRead: 0.55,
};

export const paceOf = (overrides: Partial<Pace> | undefined): Pace => ({
  ...DefaultPace,
  ...overrides,
});

/**
 * Defines what a running review does once its pull request's head or base has moved.
 */
export const ReviewBaseChangeVerdict = Object.freeze({
  /**
   * The review goes on and posts at the pinned head, since only the base moved.
   */
  ContinuePinned: 'continue-pinned',
  /**
   * The review finishes as pinned, then moves its anchors to the new head and reads the delta
   * there.
   */
  FinishThenRepoint: 'finish-then-repoint',
  /**
   * The review pins the new head and starts over, since no reader had launched.
   */
  Restart: 'restart',
  /**
   * The readers in flight stop, and the review goes on from the new head.
   */
  StopAndRepoint: 'stop-and-repoint',
  /**
   * The review goes on as pinned, since neither the head nor the base moved.
   */
  Unchanged: 'unchanged',
} as const);

export type ReviewBaseChangeVerdict =
  (typeof ReviewBaseChangeVerdict)[keyof typeof ReviewBaseChangeVerdict];

/**
 * Defines how far a review had got when its pull request's head or base was checked.
 */
export const ReviewBaseChangeStage = Object.freeze({
  /**
   * Every reader launched has reported.
   */
  Merged: 'merged',
  /**
   * No reader has launched yet.
   */
  Preparing: 'preparing',
  /**
   * Readers are launched and some have not reported.
   */
  Reading: 'reading',
} as const);

export type ReviewBaseChangeStage =
  (typeof ReviewBaseChangeStage)[keyof typeof ReviewBaseChangeStage];

/**
 * Defines how the change between the pinned head and the new head was formed.
 */
export const ReviewBaseChangeDeltaKind = Object.freeze({
  /**
   * The commits the new head added past the pinned head.
   *
   * A head that only gained commits keeps the pinned commit in the pull request, so the delta is a
   * plain commit range.
   */
  Commits: 'commits',
  /**
   * The files whose patch differs between the pinned change and the rewritten one.
   */
  Interdiff: 'interdiff',
  /**
   * No delta, since the head did not move.
   */
  None: 'none',
  /**
   * Every reviewed file, where a rewritten head left no interdiff to form.
   */
  Whole: 'whole',
} as const);

export type ReviewBaseChangeDeltaKind =
  (typeof ReviewBaseChangeDeltaKind)[keyof typeof ReviewBaseChangeDeltaKind];

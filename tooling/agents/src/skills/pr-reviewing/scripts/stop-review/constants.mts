/**
 * Defines the exit statuses the stop command returns outside an argument error.
 */
export const StopReviewExitStatus = Object.freeze({ Failed: 1, Succeeded: 0 } as const);

/**
 * Defines an exit status the stop command returns outside an argument error.
 */
export type StopReviewExitStatus = (typeof StopReviewExitStatus)[keyof typeof StopReviewExitStatus];

/**
 * Defines the shape `--head` accepts: a full commit sha, never an abbreviated one.
 */
export const StopReviewHeadPattern = /^[0-9a-f]{40}$/;

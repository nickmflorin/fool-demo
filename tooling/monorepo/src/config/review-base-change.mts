/**
 * Defines the share of a review's files that must be out of date before readers that have not
 * reported are stopped and the review goes on from the new head.
 *
 * The share is a developer's decision rather than a measured figure.
 */
export const ReviewBaseChangeRestartShare = 0.5;

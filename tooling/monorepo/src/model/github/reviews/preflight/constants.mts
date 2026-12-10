/**
 * Defines the parts of a pull request's state a review preflight reads from GitHub.
 */
export const PreflightRead = Object.freeze({
  Feedback: 'feedback',
  ReviewState: 'review-state',
} as const);

export type PreflightRead = (typeof PreflightRead)[keyof typeof PreflightRead];

/**
 * Defines the reasons a review preflight refuses to start a round.
 */
export const PreflightRefusal = Object.freeze({
  /**
   * A dismissed review of the viewer's, on a pull request whose head has not moved and that is not
   * ready for another round.
   *
   * GitHub does not report who dismissed a review, and an unmoved head shows that no push
   * dismissed it.
   */
  DismissedNotReady: 'dismissed-not-ready',
  HeadMovedNotReady: 'head-moved-not-ready',
  HumanNotesPending: 'human-notes-pending',
  VerdictOnDraft: 'verdict-on-draft',
} as const);

export type PreflightRefusal = (typeof PreflightRefusal)[keyof typeof PreflightRefusal];

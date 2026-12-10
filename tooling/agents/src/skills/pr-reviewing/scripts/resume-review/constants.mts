/**
 * Defines the exit statuses the resume command returns outside an argument error.
 */
export const ResumeReviewExitStatus = Object.freeze({ Failed: 1, Succeeded: 0 } as const);

/**
 * Defines an exit status the resume command returns outside an argument error.
 */
export type ResumeReviewExitStatus =
  (typeof ResumeReviewExitStatus)[keyof typeof ResumeReviewExitStatus];

/**
 * Defines the placeholder the printed coverage call carries in place of an owed reader's agent id.
 *
 * An owed reader is launched again, so the agent id it will have does not exist yet, and the id
 * recorded for it belongs to the run that failed.
 */
export const OwedReaderAgentId = '<agentId>';

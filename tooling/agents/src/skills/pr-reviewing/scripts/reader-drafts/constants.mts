/**
 * Defines the name the reader-drafts command parses its arguments under and prefixes its errors
 * with.
 */
export const ReaderDraftsCommandName = 'pr-reviewing:reader-drafts';

/**
 * Defines the statuses the reader-drafts command exits with once its arguments parse.
 */
export const ReaderDraftsExitStatus = Object.freeze({ Failed: 1, Succeeded: 0 } as const);

export type ReaderDraftsExitStatus =
  (typeof ReaderDraftsExitStatus)[keyof typeof ReaderDraftsExitStatus];

/**
 * Defines the file argument that names standard input in place of a path.
 */
export const StdinPath = '-';

/**
 * Defines the exit statuses the write-review-selection command ends with.
 */
export const ExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
} as const);

/**
 * Defines one exit status of the write-review-selection command.
 */
export type ExitStatus = (typeof ExitStatus)[keyof typeof ExitStatus];

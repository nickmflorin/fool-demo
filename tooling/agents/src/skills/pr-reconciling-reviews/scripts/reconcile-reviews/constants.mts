/**
 * Defines the exit statuses the reconcile-reviews command ends with.
 */
export const ExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
} as const);

export type ExitStatus = (typeof ExitStatus)[keyof typeof ExitStatus];

export const MillisecondsPerHour = 60 * 60 * 1000;

import { SubmissionOutcome } from '@tooling/monorepo/model/github/reviews/submission';

/**
 * Defines the file path that reads standard input in place of a file.
 *
 * A lone hyphen is the command-line convention for standard input.
 */
export const StdinPath = '-';

/**
 * Defines the exit status the submit-review command ends with.
 */
export const ExitStatus = Object.freeze({
  Failed: 1,
  Succeeded: 0,
} as const);

export type ExitStatus = (typeof ExitStatus)[keyof typeof ExitStatus];

/**
 * Defines the exit status the submit-review command ends with for each submission outcome.
 */
export const ExitStatusOfOutcome = Object.freeze({
  [SubmissionOutcome.Ask]: ExitStatus.Succeeded,
  [SubmissionOutcome.EmptyDiff]: ExitStatus.Succeeded,
  [SubmissionOutcome.LedgerOnly]: ExitStatus.Succeeded,
  [SubmissionOutcome.Pending]: ExitStatus.Succeeded,
  [SubmissionOutcome.Posted]: ExitStatus.Succeeded,
  [SubmissionOutcome.Rebased]: ExitStatus.Succeeded,
  [SubmissionOutcome.Refused]: ExitStatus.Failed,
  [SubmissionOutcome.Routed]: ExitStatus.Succeeded,
  [SubmissionOutcome.Withheld]: ExitStatus.Succeeded,
} as const satisfies Record<SubmissionOutcome, ExitStatus>);

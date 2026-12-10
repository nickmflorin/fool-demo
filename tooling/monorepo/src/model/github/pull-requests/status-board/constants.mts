import {
  PullRequestOperation,
  PullRequestOperationSteps,
} from '../../../../config/pull-requests/orchestration.mts';

/**
 * Defines the ways a read or a write of a session's pull request status file can fail.
 */
export const PullRequestStatusBoardFailureReason = Object.freeze({
  Absent: 'absent',
  InvalidSessionId: 'invalid-session-id',
  Unreadable: 'unreadable',
  Unwritable: 'unwritable',
});

export type PullRequestStatusBoardFailureReason =
  (typeof PullRequestStatusBoardFailureReason)[keyof typeof PullRequestStatusBoardFailureReason];

/**
 * Defines the message a {@link PullRequestStatusBoardError} reports for each failure reason.
 */
export const PullRequestStatusBoardFailureDescriptions: Record<
  PullRequestStatusBoardFailureReason,
  (sessionId: string) => string
> = {
  [PullRequestStatusBoardFailureReason.Absent]: sessionId =>
    `No pull request status file exists for session ${sessionId}.`,
  [PullRequestStatusBoardFailureReason.InvalidSessionId]: sessionId =>
    `The session id ${sessionId} cannot name a pull request status file.`,
  [PullRequestStatusBoardFailureReason.Unreadable]: sessionId =>
    `The pull request status file of session ${sessionId} could not be read.`,
  [PullRequestStatusBoardFailureReason.Unwritable]: sessionId =>
    `The pull request status file of session ${sessionId} could not be written.`,
};

/**
 * Defines the extension of each session's pull request status file.
 */
export const PullRequestStatusFileExtension = '.json';

/**
 * Defines the shape of a session id that can name a pull request status file.
 */
export const PullRequestStatusSessionIdPattern = /^[\w-]+$/;

/**
 * Defines the mark a status line's step indicator shows for each step the operation has reached.
 */
export const PullRequestStatusStepReachedMark = '■';

/**
 * Defines the mark a status line's step indicator shows for each step still ahead.
 */
export const PullRequestStatusStepAheadMark = '□';

/**
 * Defines the mark a status line shows for an absent queue position or writer.
 */
export const PullRequestStatusNoneMark = '-';

/**
 * Defines the text between two columns of a status line.
 */
export const PullRequestStatusColumnGap = '  ';

/**
 * Defines the text that ends a title cut to its column's width.
 */
export const PullRequestStatusTitleEllipsis = '…';

/**
 * Defines the characters a status line's pull request number column takes.
 */
export const PullRequestStatusNumberWidth = 6;

/**
 * Defines the characters a status line's title column takes.
 */
export const PullRequestStatusTitleWidth = 32;

/**
 * Defines the characters a status line's queue cell takes.
 */
export const PullRequestStatusQueueCellWidth = 8;

/**
 * Defines the characters a status line's writer cell takes.
 */
export const PullRequestStatusWriterCellWidth = 12;

/**
 * Defines the characters a status line's operation column takes, the longest operation's name.
 */
export const PullRequestStatusOperationWidth = Math.max(
  ...Object.values(PullRequestOperation).map(operation => operation.length),
);

/**
 * Defines the characters a status line's step indicator takes, one per step of the longest
 * operation after its first.
 */
export const PullRequestStatusIndicatorWidth =
  Math.max(...Object.values(PullRequestOperationSteps).map(steps => steps.length)) - 1;

/**
 * Defines the seconds in a minute, for the age a status line shows.
 */
export const SecondsPerMinute = 60;

/**
 * Defines the minutes in an hour, for the age a status line shows.
 */
export const MinutesPerHour = 60;

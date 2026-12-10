import type { PullRequestStatusBoardFailureReason } from './constants.mts';
import type {
  PullRequestStatusEntryInputSchema,
  PullRequestStatusUpdateSchema,
  StoredPullRequestStatusBoardSchema,
  StoredPullRequestStatusEntrySchema,
} from './schemas.mts';
import type { z } from 'zod';

export type StoredPullRequestStatusEntry = z.infer<typeof StoredPullRequestStatusEntrySchema>;

export type StoredPullRequestStatusBoard = z.infer<typeof StoredPullRequestStatusBoardSchema>;

export type PullRequestStatusUpdate = z.infer<typeof PullRequestStatusUpdateSchema>;

export type PullRequestStatusEntryInput = z.infer<typeof PullRequestStatusEntryInputSchema>;

/**
 * Defines where {@link PullRequestStatusBoard.at} finds a session's status file.
 */
export interface PullRequestStatusBoardLocation {
  readonly primaryCheckoutRoot: string;
  readonly sessionId: string;
}

/**
 * Defines the reasons a read of a status board can fail for.
 */
export type PullRequestStatusBoardReadFailureReason = Exclude<
  PullRequestStatusBoardFailureReason,
  typeof PullRequestStatusBoardFailureReason.Unwritable
>;

/**
 * Defines the reasons a write to a status board can fail for.
 */
export type PullRequestStatusBoardWriteFailureReason = Exclude<
  PullRequestStatusBoardFailureReason,
  typeof PullRequestStatusBoardFailureReason.Absent
>;

import type { Result } from '@tooling/lib/errors';

import type { CaptureWriteError } from './errors.mts';
import type { ReviewProcedureRecord } from '../../../../config/pull-requests/review-procedure-events.mts';
import type { ReviewWriteCall } from '../../tool-calls/index.mts';
import type { GitHubRepository } from '../../types.mts';
import type { WriteState } from '../ledger/index.mts';
import type { OpenCapture } from '../procedure-log/index.mts';
import type { CapturedCall } from '../types.mts';

/**
 * Defines whether a judged write's payload is recorded, and its write state.
 */
export interface LedgerLookup {
  readonly isRecorded: boolean;
  readonly writeState: null | WriteState;
}

/**
 * Defines the writes a judge of pull request writes judges, and what it reads to judge them.
 */
export interface ReviewWriteJudgeOptions {
  readonly calls: readonly ReviewWriteCall[];
  readonly capturesDirectory: string;
  readonly checkoutRoot: string;
  /**
   * The repository the checkout's remote names, which `gh` writes to where a call names none, or
   * null where the remote names no GitHub repository.
   */
  readonly defaultRepository: GitHubRepository | null;
  /**
   * The review skill's capture that is holding the session's review writes, or null where none is.
   */
  readonly holdingCapture: null | OpenCapture;
  readonly isDeny: boolean;
  readonly reviewRecords: readonly ReviewProcedureRecord[];
  readonly sessionId: string;
  readonly toolInput: unknown;
}

/**
 * Defines a judge of the writes one tool call makes on a pull request.
 */
export interface IReviewWriteJudge {
  /**
   * The reasons the judged writes are held, each once and joined, or null where none is held.
   *
   * A reason whose capture will be recorded carries the captured note, and every reason carries the
   * warn note where the mode is not deny. Reading the reason records nothing.
   */
  readonly reason: null | string;
  /**
   * Records the capture of each held write whose call is captured, returning how many it recorded,
   * or the failure of a capture write.
   */
  recordCaptures(): Result<number, CaptureWriteError>;
}

/**
 * Defines the reason one judged write is held, with the capture its refusal records, if any.
 */
export interface ReviewWriteJudgment {
  readonly capture: CapturedCall | null;
  readonly reason: string;
}

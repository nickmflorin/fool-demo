import type { UnpostedOutcome } from './types.mts';
import type { PostedCommentError } from '../../client/index.mts';
import type { Hash } from '../ledger/index.mts';

import { RecordedWriteRefusal } from '../../../../config/pull-requests/ledger.mts';
import { isUnsentWrite, WithdrawnReviewError } from '../../client/index.mts';
import { WriteState } from '../ledger/index.mts';

import { DuplicateWriteError, OutcomeUnknownError, WriteFailedError } from './errors.mts';

/**
 * Builds the error that reports the ledger's refusal of a write.
 */
export const refusalErrorOf = (
  refusal: RecordedWriteRefusal,
  payloadHash: Hash,
): DuplicateWriteError | OutcomeUnknownError => {
  switch (refusal) {
    case RecordedWriteRefusal.Duplicate:
      return new DuplicateWriteError({ payloadHash });
    case RecordedWriteRefusal.Unknown:
      return new OutcomeUnknownError({ payloadHash });
  }
};

/**
 * Reports whether a failed write is known to have left nothing on GitHub.
 *
 * Any other failure may have posted, so recording it as failed and retrying it would allow a second
 * copy.
 */
const isNotCarriedOut = (cause: PostedCommentError): boolean =>
  isUnsentWrite(cause) || cause instanceof WithdrawnReviewError;

/**
 * Builds the outcome of a write GitHub did not confirm, failed where the call is known not to have
 * reached GitHub and unknown for every other failure.
 */
export const unpostedOutcomeOf = (cause: PostedCommentError, payloadHash: Hash): UnpostedOutcome =>
  isNotCarriedOut(cause)
    ? { error: new WriteFailedError({ cause, payloadHash }), state: WriteState.Failed }
    : { error: new OutcomeUnknownError({ cause, payloadHash }), state: WriteState.Unknown };

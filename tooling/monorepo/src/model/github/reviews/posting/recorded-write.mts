import type { Result } from '@tooling/lib/errors';

import type {
  LedgerSaveError,
  ReviewWriteOutcome,
  UnpostedOutcome,
  WriteIdentity,
} from './types.mts';
import type { Hash, IllegalTransition, ReviewLedger } from '../ledger/index.mts';

import { UnrecordedOutcomeError } from './errors.mts';

/**
 * Records the outcomes of one identified review write in the ledger under the write's payload hash,
 * and returns the failure of a write GitHub did not confirm.
 */
export class RecordedWrite {
  readonly #identity: WriteIdentity;

  private constructor(identity: WriteIdentity) {
    this.#identity = identity;
  }

  public get payloadHash(): Hash {
    return this.#identity.payloadHash;
  }

  public static of(identity: WriteIdentity): RecordedWrite {
    return new RecordedWrite(identity);
  }

  public outcomeSaved(
    moved: Result<ReviewLedger, IllegalTransition>,
    unposted: UnpostedOutcome,
  ): Result<never, UnpostedOutcome['error'] | UnrecordedOutcomeError> {
    const saved = this.saved(moved, { githubCommentId: null, state: unposted.state });
    if (saved.error) {
      return {
        error: new UnrecordedOutcomeError({
          cause: saved.error,
          outcome: unposted.error,
          payloadHash: this.#identity.payloadHash,
        }),
      };
    }
    return { error: unposted.error };
  }

  public saved<Failure extends Error = never>(
    moved: Result<ReviewLedger, Failure>,
    outcome: ReviewWriteOutcome,
  ): Result<ReviewLedger, Failure | LedgerSaveError> {
    if (moved.data === undefined) {
      return { error: moved.error };
    }
    return moved.data.recordWrite({ ...outcome, ...this.#identity }).save();
  }
}

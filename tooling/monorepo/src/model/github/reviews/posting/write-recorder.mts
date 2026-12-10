import type { Result } from '@tooling/lib/errors';

import type {
  IdentifiedWrite,
  PostingRouteAtOptions,
  RecordedWritePlan,
  ReviewRecognition,
} from './types.mts';
import type { ReviewWriteCall } from '../../tool-calls/index.mts';
import type { LedgerBusy, LedgerReadOnly, LedgerUnreadable } from '../ledger/index.mts';

import { ReviewWriteGap } from '../../../../config/pull-requests/review-write-classes.mts';
import { ReviewWriteCalls } from '../../tool-calls/index.mts';
import { HashSchema, ReviewLedger } from '../ledger/index.mts';
import { WritePayload } from '../write-payload.mts';

import { RecognizedTool } from './constants.mts';
import { UnidentifiedWriteError } from './errors.mts';
import { RecordedWrite } from './recorded-write.mts';

/**
 * Runs a review write's step over the pull request's writable ledger under its lock, with the
 * {@link RecordedWrite} that records the write's outcomes, and refuses a write whose payload or
 * repository is not identified in full.
 */
export class WriteRecorder {
  readonly #options: Pick<PostingRouteAtOptions, 'cwd' | 'ledger'>;

  private constructor(options: Pick<PostingRouteAtOptions, 'cwd' | 'ledger'>) {
    this.#options = options;
  }

  #recognized({ body, command, event, writeClass }: ReviewRecognition): ReviewWriteCall {
    const { members } = ReviewWriteCalls.in({
      cwd: this.#options.cwd,
      tool_input: { command },
      tool_name: RecognizedTool,
    });
    const call = members.at(0);
    /* istanbul ignore if -- the route builds this command, so a misread is a broken invariant */
    if (
      call?.body !== body ||
      call.event !== event ||
      call.writeClass !== writeClass ||
      members.length !== 1
    ) {
      throw new Error(
        "The review-write recognizer did not read a posting route's own command as one " +
          `${writeClass} write carrying the posted body and event.`,
      );
    }
    return call;
  }

  public static at(options: Pick<PostingRouteAtOptions, 'cwd' | 'ledger'>): WriteRecorder {
    return new WriteRecorder(options);
  }

  public identified(plan: RecordedWritePlan): Result<IdentifiedWrite, UnidentifiedWriteError> {
    const call = this.#recognized(plan);
    const writePayload = WritePayload.of(call.payloadInputs);
    if (!writePayload.isIdentified) {
      return { error: new UnidentifiedWriteError({ gaps: call.payloadInputs.gaps }) };
    }
    if (call.gitHubRepository === null) {
      return { error: new UnidentifiedWriteError({ gaps: [ReviewWriteGap.Repository] }) };
    }
    return {
      data: {
        key: { ...call.gitHubRepository, pullRequest: plan.pullRequest },
        repository: call.gitHubRepository,
        write: RecordedWrite.of({
          payloadHash: HashSchema.parse(writePayload.hash),
          target: call.target,
          writeClass: plan.writeClass,
        }),
      },
    };
  }

  public recording<Data, Failure extends Error>(
    plan: RecordedWritePlan,
    step: (ledger: ReviewLedger, write: RecordedWrite) => Result<Data, Failure>,
  ): Result<
    Data,
    Failure | LedgerBusy | LedgerReadOnly | LedgerUnreadable | UnidentifiedWriteError
  > {
    const { data, error } = this.identified(plan);
    if (error) {
      return { error };
    }
    return ReviewLedger.lockedWritable(data.key, this.#options.ledger, ledger =>
      step(ledger, data.write),
    );
  }
}

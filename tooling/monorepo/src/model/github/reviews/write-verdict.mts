import type { OpenCapture } from './procedure-log/index.mts';
import type {
  IReviewWriteVerdict,
  ReviewWriteRefusal,
  ReviewWriteVerdictInputs,
} from './types.mts';
import type { ReviewWriteClass } from '../../../config/pull-requests/review-write-classes.mts';
import type {
  FormatOnlyClass,
  HandRunRefusedClass,
} from '../../../config/pull-requests/review-write-denials.mts';

import {
  RecordedWriteRefusal,
  RecordedWriteRefusals,
} from '../../../config/pull-requests/ledger.mts';
import { ReviewGatedClasses } from '../../../config/pull-requests/review-write-classes.mts';
import {
  FormatOnlySubcommands,
  HandRunRefusedHolds,
  ReviewWriteCapturedReviewTail,
  ReviewWriteFormatOnlyTail,
  ReviewWriteHold,
  ReviewWriteRefusalOpenings,
  ReviewWriteUnknownOutcomeTail,
} from '../../../config/pull-requests/review-write-denials.mts';
import { Lazy } from '../../base/lazy.mts';

const isFormatOnlyClass = (writeClass: ReviewWriteClass): writeClass is FormatOnlyClass =>
  Object.hasOwn(FormatOnlySubcommands, writeClass);

const isHandRunRefusedClass = (writeClass: ReviewWriteClass): writeClass is HandRunRefusedClass =>
  Object.hasOwn(HandRunRefusedHolds, writeClass);

/**
 * Decides whether a holding capture covers the pull request a write names.
 *
 * A GitHub GraphQL review mutation can name no pull request, so a side that names none counts as
 * covered rather than letting the write past the hold.
 */
const isCovering = ({ pullRequest }: OpenCapture, callPullRequest: null | number): boolean =>
  pullRequest === null || callPullRequest === null || pullRequest === callPullRequest;

const capturedReviewTextOf = ({ pullRequest, skill }: OpenCapture): string => {
  const source = skill === null ? '' : ` (\`${skill}\`)`;
  const command = `pr-reviewing ${pullRequest ?? '<pr>'} --code-review=captured`;
  return [
    `${ReviewWriteRefusalOpenings[ReviewWriteHold.CapturedReview]}${source}, and its findings`,
    `reach GitHub only as part of a composed review. Run \`${command}\`.`,
    ReviewWriteCapturedReviewTail,
  ].join(' ');
};

const refusalTextOf = (refusal: ReviewWriteRefusal): string => {
  switch (refusal.hold) {
    case ReviewWriteHold.CapturedReview: {
      return capturedReviewTextOf(refusal.capture);
    }
    case ReviewWriteHold.DuplicateWrite:
    case ReviewWriteHold.HandRunCommentDelete: {
      return ReviewWriteRefusalOpenings[refusal.hold];
    }
    case ReviewWriteHold.UnknownWriteOutcome: {
      return [
        `review-write-gate: an earlier post of this ${refusal.subcommand}`,
        ReviewWriteRefusalOpenings[refusal.hold],
        `\`pr-feedback ${refusal.subcommand}\``,
        ReviewWriteUnknownOutcomeTail,
      ].join(' ');
    }
    case ReviewWriteHold.UnrecordedFormatOnly: {
      return [
        `review-write-gate: this ${refusal.subcommand}`,
        ReviewWriteRefusalOpenings[refusal.hold],
        `\`pr-feedback ${refusal.subcommand}\`,`,
        ReviewWriteFormatOnlyTail,
      ].join(' ');
    }
  }
};

/**
 * Decides whether one write to a pull request is refused, words the refusal, and decides whether
 * its call is captured.
 */
export class ReviewWriteVerdict implements IReviewWriteVerdict {
  readonly #inputs: ReviewWriteVerdictInputs;
  readonly #refusingCapture = new Lazy((): null | OpenCapture =>
    ReviewGatedClasses[this.#inputs.writeClass] &&
    !this.#inputs.isRecorded &&
    this.#inputs.holdingCapture !== null &&
    isCovering(this.#inputs.holdingCapture, this.#inputs.pullRequest)
      ? this.#inputs.holdingCapture
      : null,
  );
  readonly #refusal = new Lazy((): null | ReviewWriteRefusal => {
    if (this.#refusingCapture.value !== null) {
      return { capture: this.#refusingCapture.value, hold: ReviewWriteHold.CapturedReview };
    }
    if (isHandRunRefusedClass(this.#inputs.writeClass)) {
      return { hold: HandRunRefusedHolds[this.#inputs.writeClass] };
    }
    return isFormatOnlyClass(this.#inputs.writeClass)
      ? this.#formatOnlyRefusal(this.#inputs.writeClass)
      : null;
  });
  readonly #refusalText = new Lazy((): null | string =>
    this.refusal === null ? null : refusalTextOf(this.refusal),
  );

  private constructor(inputs: ReviewWriteVerdictInputs) {
    this.#inputs = inputs;
  }

  public get capturesCall(): boolean {
    return this.#refusingCapture.value !== null;
  }

  public get refusal(): null | ReviewWriteRefusal {
    return this.#refusal.value;
  }

  public get refusalText(): null | string {
    return this.#refusalText.value;
  }

  #formatOnlyRefusal(writeClass: FormatOnlyClass): null | ReviewWriteRefusal {
    if (this.#inputs.isCommand) {
      return null;
    }
    const subcommand = FormatOnlySubcommands[writeClass];
    if (this.#inputs.writeState === null) {
      return this.#inputs.isRecorded
        ? null
        : { hold: ReviewWriteHold.UnrecordedFormatOnly, subcommand };
    }
    const recordedRefusal = RecordedWriteRefusals[this.#inputs.writeState];
    if (recordedRefusal === null) {
      return null;
    }
    return this.#recordedWriteRefusal(recordedRefusal, subcommand);
  }

  #recordedWriteRefusal(
    recordedRefusal: RecordedWriteRefusal,
    subcommand: (typeof FormatOnlySubcommands)[FormatOnlyClass],
  ): ReviewWriteRefusal {
    switch (recordedRefusal) {
      case RecordedWriteRefusal.Duplicate: {
        return { hold: ReviewWriteHold.DuplicateWrite };
      }
      case RecordedWriteRefusal.Unknown: {
        return { hold: ReviewWriteHold.UnknownWriteOutcome, subcommand };
      }
    }
  }

  public static of(inputs: ReviewWriteVerdictInputs): ReviewWriteVerdict {
    return new ReviewWriteVerdict(inputs);
  }
}

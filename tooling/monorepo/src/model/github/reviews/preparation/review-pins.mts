import type { Result } from '@tooling/lib/errors';

import type { ReviewPinsInput, ReviewPinsRead, ReviewPinsReadOptions } from './types.mts';

import { ReviewHeadRefPrefix, ReviewOriginPrefix, ReviewPinsReadKind } from './constants.mts';
import { ReviewPreparationError } from './errors.mts';

/**
 * Pins a pull request's review to the head it fetched, the merge base with the base branch and
 * that branch's tip.
 */
export class ReviewPins {
  readonly #input: ReviewPinsInput;

  private constructor(input: ReviewPinsInput) {
    this.#input = input;
  }

  public get baseRef(): string {
    return this.#input.baseRef;
  }

  public get baseTip(): string {
    return this.#input.baseTip;
  }

  public get head(): string {
    return this.#input.head;
  }

  public get line(): string {
    return `pins: head ${this.#input.head}, merge base ${this.#input.mergeBase}, ${this.#tip}`;
  }

  public get mergeBase(): string {
    return this.#input.mergeBase;
  }

  public get originBase(): string {
    return `${ReviewOriginPrefix}${this.#input.baseRef}`;
  }

  public get range(): string {
    return `${this.#input.mergeBase}...${this.#input.head}`;
  }

  public get ref(): string {
    return `${ReviewHeadRefPrefix}${this.#input.number}`;
  }

  get #tip(): string {
    return `${this.#input.baseRef} at ${this.#input.baseTip}`;
  }

  public static of(input: ReviewPinsInput): ReviewPins {
    return new ReviewPins(input);
  }

  public static read({
    base,
    git,
    head,
    number,
  }: ReviewPinsReadOptions): Result<ReviewPinsRead, ReviewPreparationError> {
    const ref = `${ReviewHeadRefPrefix}${number}`;
    const fetched = git.fetchOriginRefs([`+pull/${number}/head:${ref}`, base]);
    if (fetched.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: fetched.error,
          detail: `git could not fetch the head of pull request #${number} and its base ${base}`,
        }),
      };
    }
    const pinned = git.getCommitId(ref);
    if (pinned.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: pinned.error,
          detail: `git could not resolve ${ref}`,
        }),
      };
    }
    if (pinned.data !== head) {
      return { data: { fetched: pinned.data, kind: ReviewPinsReadKind.Moved } };
    }
    const originBase = `${ReviewOriginPrefix}${base}`;
    const mergeBase = git.getMergeBase({ base: originBase, head: ref });
    if (mergeBase.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: mergeBase.error,
          detail: `git could not find the merge base of ${ref} with ${originBase}`,
        }),
      };
    }
    const baseTip = git.getCommitId(originBase);
    if (baseTip.error !== undefined) {
      return {
        error: new ReviewPreparationError({
          cause: baseTip.error,
          detail: `git could not resolve ${originBase}`,
        }),
      };
    }
    return {
      data: {
        kind: ReviewPinsReadKind.Pinned,
        pins: ReviewPins.of({
          baseRef: base,
          baseTip: baseTip.data,
          head,
          mergeBase: mergeBase.data,
          number,
        }),
      },
    };
  }
}

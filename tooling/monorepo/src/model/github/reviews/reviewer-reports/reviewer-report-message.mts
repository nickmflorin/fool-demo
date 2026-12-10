import type { IReviewerReportMessage } from './types.mts';

import {
  ReviewerErrorMessageMaxLength,
  ReviewerErrorPatterns,
} from '../../../../config/pull-requests/reviewing.mts';
import { Lazy } from '../../../base/lazy.mts';

/**
 * Resolves whether a reviewer subagent's final message is a report or an error notice.
 */
export class ReviewerReportMessage implements IReviewerReportMessage {
  readonly #text: string;
  readonly #trimmed = new Lazy((): string => this.#text.trim());
  readonly #isError = new Lazy(
    (): boolean =>
      this.#trimmed.value.length <= ReviewerErrorMessageMaxLength &&
      ReviewerErrorPatterns.some(pattern => pattern.test(this.#trimmed.value)),
  );
  readonly #isReport = new Lazy(
    (): boolean => this.#trimmed.value.length > 0 && !this.#isError.value,
  );

  private constructor(text: string) {
    this.#text = text;
  }

  public get isError(): boolean {
    return this.#isError.value;
  }

  public get isReport(): boolean {
    return this.#isReport.value;
  }

  public static of(text: string): ReviewerReportMessage {
    return new ReviewerReportMessage(text);
  }
}

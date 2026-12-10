import type { ReviewMarker } from './review-marker.mts';
import type { DiffLines } from '../../unified-diff.mts';
import type { FeedbackItem } from '../feedback/index.mts';

import { Lazy } from '../../../base/lazy.mts';

/**
 * Defines a rendered review comment anchored to one line of a file in the diff.
 */
export interface InlineComment {
  readonly body: string;
  readonly line: number;
  readonly path: string;
}

/**
 * Defines the inputs a {@link GateReview} is rendered from.
 */
export interface GateReviewOptions {
  readonly diffLines: DiffLines;
  readonly findings: readonly FeedbackItem[];
  readonly marker: ReviewMarker;
  readonly summary: string;
}

/**
 * Renders the gate's findings as a review: a finding on a line the diff holds becomes an inline
 * comment, and every other finding is listed in the body, so no finding is dropped.
 *
 * GitHub rejects a whole review when any one of its inline comments targets a line outside the
 * diff.
 */
export class GateReview {
  readonly #options: GateReviewOptions;
  readonly #body = new Lazy(() => {
    const listed = this.#options.findings.filter(finding => !this.#isInline(finding));
    return [
      this.#options.summary,
      ...(listed.length > 0 ? [listed.map(finding => finding.listedLine).join('\n')] : []),
      this.#options.marker.text,
    ].join('\n\n');
  });
  readonly #comments = new Lazy((): readonly InlineComment[] =>
    this.#options.findings.flatMap(finding =>
      finding.line !== undefined && this.#isInline(finding)
        ? [{ body: finding.inlineText, line: finding.line, path: finding.path }]
        : [],
    ),
  );

  private constructor(options: GateReviewOptions) {
    this.#options = options;
  }

  public get body(): string {
    return this.#body.value;
  }

  public get comments(): readonly InlineComment[] {
    return this.#comments.value;
  }

  #isInline(finding: FeedbackItem): boolean {
    return (
      finding.line !== undefined &&
      this.#options.diffLines.get(finding.path)?.has(finding.line) === true
    );
  }

  public static of(options: GateReviewOptions): GateReview {
    return new GateReview(options);
  }
}

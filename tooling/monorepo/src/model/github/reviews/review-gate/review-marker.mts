import { Outcome } from './outcome.mts';

const MarkerPattern = /<!-- pr-review-gate head=(\S+) outcome=(\S+) -->/g;

const isOutcome = (value: string | undefined): value is Outcome =>
  Object.values(Outcome).includes(value as Outcome);

/**
 * Records the head commit a gate review covered and the outcome the gate reached, as the marker a
 * review body carries.
 */
export class ReviewMarker {
  /**
   * The SHA of the head commit the review covered.
   */
  public readonly head: string;
  public readonly outcome: Outcome;

  private constructor(head: string, outcome: Outcome) {
    this.head = head;
    this.outcome = outcome;
  }

  /**
   * The marker as the HTML comment a review body carries.
   *
   * Reviews already posted on GitHub carry this exact text, so a format changed by a single
   * character no longer recognizes the marker in any of them.
   */
  public get text(): string {
    return `<!-- pr-review-gate head=${this.head} outcome=${this.outcome} -->`;
  }

  /**
   * Finds the last marker in a review body, or null where the body holds no marker with a known
   * outcome.
   */
  public static lastIn(body: string): null | ReviewMarker {
    const last = [...body.matchAll(MarkerPattern)].at(-1);
    const head = last?.at(1);
    const outcome = last?.at(2);
    return isOutcome(outcome) && head !== undefined ? new ReviewMarker(head, outcome) : null;
  }

  public static of(head: string, outcome: Outcome): ReviewMarker {
    return new ReviewMarker(head, outcome);
  }
}

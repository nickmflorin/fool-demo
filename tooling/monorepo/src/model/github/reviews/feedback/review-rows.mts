import type {
  FeedbackReviewInput,
  PlacedReviewRow,
  ReviewPlacement,
  ReviewRowsData,
  SourcedMessage,
} from './types.mts';

import { Lazy } from '../../../base/lazy.mts';
import { AgentReplyMarker } from '../agent-reply-marker.mts';

import {
  FeedbackOrigin,
  itemIdPatternOf,
  ReviewPlacementKind,
  ReviewRowIdSeparator,
} from './constants.mts';
import { FeedbackMessages } from './feedback-messages.mts';
import { FeedbackReviewState } from './inventory.mts';
import { PostedReviewBody } from './posted-review-body.mts';

/**
 * Resolves the rows of the Other feedback tables in a pull request's reviews as feedback items, and
 * which comments name and answer each row.
 */
export class ReviewRows {
  readonly #data: ReviewRowsData;
  readonly #chronologicalByRowId = new Lazy(
    (): Map<string, PlacedReviewRow[]> =>
      Map.groupBy(
        this.#data.reviews
          .toSorted(
            (first, second) =>
              FeedbackMessages.instantOf(first.at) - FeedbackMessages.instantOf(second.at),
          )
          .flatMap(review => this.rowsOf(review)),
        placed => placed.row.id,
      ),
  );

  private constructor(data: ReviewRowsData) {
    this.#data = data;
  }

  public static of(data: ReviewRowsData): ReviewRows {
    return new ReviewRows(data);
  }

  /**
   * Decides whether a comment answers one row of a review's Other feedback table: a comment that
   * names the row and that the reviewer did not write, unless the reviewer is the pull request's
   * author.
   *
   * On a self-review the reviewer and the pull request's author are one account, so that account's
   * own later comment answers the row.
   */
  public isAnsweredBy(placed: PlacedReviewRow, reply: SourcedMessage): boolean {
    if (reply.author === placed.review.author && placed.review.author !== this.#data.author) {
      return false;
    }
    return this.isNamedBy(placed, reply);
  }

  /**
   * Decides whether a comment names one row of a review's Other feedback table, whoever wrote it.
   *
   * A row id recurs across reviews, so a comment that names a row only in its text names the row of
   * the reviewer's latest review before the comment whose table holds that id.
   */
  public isNamedBy({ itemId, review, row }: PlacedReviewRow, reply: SourcedMessage): boolean {
    if (reply.isNoise) {
      return false;
    }
    const repliedAt = FeedbackMessages.instantOf(reply.at);
    if (repliedAt <= FeedbackMessages.instantOf(review.at)) {
      return false;
    }
    const marker = AgentReplyMarker.of(reply.body);
    return (
      marker.answeredItemId === itemId ||
      (itemIdPatternOf(row.id).test(marker.text) &&
        this.#chronologicalByRowId.value
          .get(row.id)
          ?.findLast(
            placed =>
              placed.review.author === review.author &&
              FeedbackMessages.instantOf(placed.review.at) < repliedAt,
          )?.itemId === itemId)
    );
  }

  /**
   * Places a review's feedback among the pull request's items, as a {@link ReviewPlacement}.
   *
   * A dismissed review places nothing, and neither does the viewer's own review on another
   * author's pull request. Another reviewer's review with no rows places its body, and every other
   * review places its rows under their origin.
   */
  public placementOf(review: FeedbackReviewInput): ReviewPlacement {
    switch (review.state) {
      case FeedbackReviewState.Approved:
      case FeedbackReviewState.ChangesRequested:
      case FeedbackReviewState.Commented: {
        const rows = this.rowsOf(review);
        if (review.author !== this.#data.viewer) {
          return rows.length === 0
            ? { kind: ReviewPlacementKind.Body }
            : { kind: ReviewPlacementKind.Rows, origin: FeedbackOrigin.PeerReview, rows };
        }
        return this.#data.viewer === this.#data.author
          ? { kind: ReviewPlacementKind.Rows, origin: FeedbackOrigin.SelfReview, rows }
          : { kind: ReviewPlacementKind.None };
      }
      case FeedbackReviewState.Dismissed:
        return { kind: ReviewPlacementKind.None };
    }
  }

  public rowsOf(review: FeedbackReviewInput): PlacedReviewRow[] {
    return PostedReviewBody.of(review.body).otherFeedbackRows.map(row => ({
      itemId: `${this.#data.messages.reviewItemIdOf(review)}${ReviewRowIdSeparator}${row.id}`,
      review,
      row,
    }));
  }
}

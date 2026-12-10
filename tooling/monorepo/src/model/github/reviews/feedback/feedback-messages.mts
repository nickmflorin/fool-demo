import { DateTime } from 'luxon';
import { withoutFencedLines } from '@tooling/lib/markdown';

import type { FeedbackMessage } from './inventory.mts';
import type {
  FeedbackCommentInput,
  FeedbackReplyToOptions,
  FeedbackReviewInput,
  PullRequestFeedbackInput,
  SourcedMessage,
} from './types.mts';
import type { FeedbackNoiseLogin } from '../../../../config/pull-requests/feedback-collection.mts';

import {
  FeedbackAcknowledgments,
  FeedbackFailedReviewNotices,
  FeedbackNoiseLogins,
} from '../../../../config/pull-requests/feedback-collection.mts';
import { BareCommandCommentPatterns } from '../../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../../base/lazy.mts';

import {
  CommentItemIdPrefix,
  InlineCodePattern,
  MentionPattern,
  ReviewItemIdPrefix,
  TrailingPunctuationPattern,
} from './constants.mts';
import { FeedbackReviewState } from './inventory.mts';

/**
 * Builds the messages of a pull request's reviews and comments, marking which of them are noise.
 */
export class FeedbackMessages {
  static readonly #acknowledgmentPhrases = new Lazy(
    (): Set<string> =>
      new Set(FeedbackAcknowledgments.map(phrase => FeedbackMessages.#normalizedOf(phrase))),
  );
  readonly #input: PullRequestFeedbackInput;
  readonly #bodiedReviews = new Lazy((): FeedbackReviewInput[] =>
    this.#input.reviews.filter(review => review.body.trim() !== ''),
  );
  readonly #standingReviews = new Lazy((): readonly FeedbackReviewInput[] =>
    this.#bodiedReviews.value.filter(review => review.state !== FeedbackReviewState.Dismissed),
  );

  private constructor(input: PullRequestFeedbackInput) {
    this.#input = input;
  }

  public get bodiedReviews(): FeedbackReviewInput[] {
    return this.#bodiedReviews.value;
  }

  /**
   * The reviews with a body that no one dismissed.
   *
   * A dismissed review no longer stands as feedback, so it neither awaits a reply nor precedes a
   * reply that names no one.
   */
  public get standingReviews(): readonly FeedbackReviewInput[] {
    return this.#standingReviews.value;
  }

  static #isCommandComment(body: string): boolean {
    return BareCommandCommentPatterns.some(pattern => pattern.test(body.trim()));
  }

  static #isFailedReviewNotice({
    author,
    body,
  }: Pick<FeedbackReviewInput, 'author' | 'body'>): boolean {
    return FeedbackFailedReviewNotices.some(
      ({ login, openings }) =>
        login === author && openings.some(text => body.trim().startsWith(text)),
    );
  }

  static #isNoiseLogin(author: string): boolean {
    return FeedbackNoiseLogins.includes(author as FeedbackNoiseLogin);
  }

  static #mentionsOf(body: string): Set<string> {
    return new Set(
      (
        withoutFencedLines(body, { fill: 'empty' })
          .replaceAll(InlineCodePattern, ' ')
          .match(MentionPattern) ?? []
      ).map(name => name.slice(1).toLowerCase()),
    );
  }

  static #normalizedOf(text: string): string {
    return text.trim().toLowerCase().replace(TrailingPunctuationPattern, '');
  }

  #messageOf(message: Omit<SourcedMessage, 'isOurs'>): SourcedMessage {
    return { ...message, isOurs: message.author === this.#input.viewer };
  }

  public static instantOf(at: string): number {
    return DateTime.fromISO(at, { zone: 'utc' }).toMillis();
  }

  public static isAcknowledgment({ body, isOurs }: SourcedMessage): boolean {
    return (
      !isOurs &&
      FeedbackMessages.#acknowledgmentPhrases.value.has(FeedbackMessages.#normalizedOf(body))
    );
  }

  public static isKept(message: SourcedMessage): boolean {
    return !message.isNoise && !FeedbackMessages.isAcknowledgment(message);
  }

  /**
   * Decides whether a reply answers the given author, from the users it mentions or, where it
   * mentions none, from who wrote the latest earlier message.
   */
  public static isReplyTo(
    reply: SourcedMessage,
    { author, earlier }: FeedbackReplyToOptions,
  ): boolean {
    const mentioned = FeedbackMessages.#mentionsOf(reply.body);
    return mentioned.size === 0
      ? earlier.findLast(
          message => FeedbackMessages.instantOf(message.at) < FeedbackMessages.instantOf(reply.at),
        )?.author === author
      : mentioned.has(author.toLowerCase());
  }

  public static of(input: PullRequestFeedbackInput): FeedbackMessages {
    return new FeedbackMessages(input);
  }

  public commentItemIdOf({ id, nodeId }: FeedbackCommentInput): string {
    return `${CommentItemIdPrefix}${id ?? nodeId}`;
  }

  public commentMessageOf({ author, body, createdAt, id }: FeedbackCommentInput): SourcedMessage {
    return this.#messageOf({
      at: createdAt,
      author,
      body,
      isNoise: FeedbackMessages.#isNoiseLogin(author) || FeedbackMessages.#isCommandComment(body),
      numericId: id,
    });
  }

  public isResponse({ author, isOurs }: FeedbackMessage): boolean {
    return isOurs || author === this.#input.author;
  }

  public reviewItemIdOf({ id, nodeId }: FeedbackReviewInput): string {
    return `${ReviewItemIdPrefix}${id ?? nodeId}`;
  }

  public reviewMessageOf({ at, author, body, id }: FeedbackReviewInput): SourcedMessage {
    return this.#messageOf({
      at,
      author,
      body,
      isNoise:
        FeedbackMessages.#isNoiseLogin(author) ||
        FeedbackMessages.#isCommandComment(body) ||
        FeedbackMessages.#isFailedReviewNotice({ author, body }),
      numericId: id,
    });
  }
}

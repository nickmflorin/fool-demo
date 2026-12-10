import type { CollectedItem, FeedbackAnchor } from './inventory.mts';
import type { IUnansweredItems, UnansweredEntry } from './types.mts';

import { Lazy } from '../../../base/lazy.mts';

import { FeedbackOrigin, ReplyToPrefix } from './constants.mts';
import { FeedbackItemKind } from './inventory.mts';

/**
 * Resolves which review feedback items addressed to the answering side have no reply from it.
 *
 * By product decision an item counts as answered once the answering side has the last word, even
 * where that reply asks a question and leaves the conversation open, and its thread need not be
 * resolved.
 *
 * A self-review item, a thread the viewer opened or a row of a review the viewer submitted on the
 * viewer's own pull request, that still holds only its opening message is the exception, and stays
 * unanswered.
 */
export class UnansweredItems implements IUnansweredItems {
  readonly #entries = new Lazy((): readonly UnansweredEntry[] =>
    this.items.map(item => ({ id: item.id, line: UnansweredItems.#lineOf(item) })),
  );
  readonly #inventory: readonly CollectedItem[];
  readonly #items = new Lazy((): readonly CollectedItem[] =>
    this.#inventory.filter(item => UnansweredItems.#isAwaitingReply(item)),
  );

  private constructor(inventory: readonly CollectedItem[]) {
    this.#inventory = inventory;
  }

  public get count(): number {
    return this.items.length;
  }

  public get entries(): readonly UnansweredEntry[] {
    return this.#entries.value;
  }

  public get ids(): readonly string[] {
    return this.entries.map(({ id }) => id);
  }

  public get isEmpty(): boolean {
    return this.count === 0;
  }

  public get items(): readonly CollectedItem[] {
    return this.#items.value;
  }

  public get lines(): readonly string[] {
    return this.entries.map(({ line }) => line);
  }

  static #isAwaitingReply({ isAddressedToUs, messages, origin }: CollectedItem): boolean {
    const latest = messages.at(-1);
    if (!isAddressedToUs || latest === undefined) {
      return false;
    }
    if (!latest.isOurs) {
      return true;
    }
    return UnansweredItems.isUnansweredOpening({ messages, origin });
  }

  static #lineOf({ anchor, body, id, kind, replyCommentId }: CollectedItem): string {
    switch (kind) {
      case FeedbackItemKind.ConversationComment:
      case FeedbackItemKind.ReviewBody:
        return [id, ...UnansweredItems.placesOf(anchor)].join(' ');
      case FeedbackItemKind.ReviewRow:
        return [id, ...UnansweredItems.placesOf(anchor), body].join(' ');
      case FeedbackItemKind.Thread:
        return [
          id,
          ...(replyCommentId === null ? [] : [`${ReplyToPrefix}${replyCommentId}`]),
          ...UnansweredItems.placesOf(anchor),
        ].join(' ');
    }
  }

  /**
   * Returns whether an item whose latest message is the answering side's own is still unanswered,
   * which holds for a self-review item that has only its opening message.
   */
  public static isUnansweredOpening({
    messages,
    origin,
  }: Pick<CollectedItem, 'messages' | 'origin'>): boolean {
    switch (origin) {
      case FeedbackOrigin.OwnNotes:
      case FeedbackOrigin.PeerReview:
        return false;
      case FeedbackOrigin.SelfReview:
        return messages.length === 1;
    }
  }

  public static of(inventory: readonly CollectedItem[]): UnansweredItems {
    return new UnansweredItems(inventory);
  }

  /**
   * Lists the place an item's line names for its anchor, which is empty for an item anchored to no
   * file.
   */
  public static placesOf(anchor: FeedbackAnchor | null): readonly string[] {
    if (anchor === null) {
      return [];
    }
    return [anchor.line === null ? anchor.path : `${anchor.path}:${anchor.line}`];
  }
}

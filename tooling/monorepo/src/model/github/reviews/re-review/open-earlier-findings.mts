import type {
  IOpenEarlierFindings,
  OpenEarlierFindingsOptions,
  OpenEarlierFindingsReading,
  OpenEarlierFindingsReadOptions,
} from './types.mts';
import type { PostedStub } from '../ledger/types/index.mts';

import { Lazy } from '../../../base/lazy.mts';
import { FeedbackReviewEvent } from '../feedback/constants.mts';
import { FeedbackItem } from '../feedback/feedback-item.mts';
import { ItemOrigin, ledgerKeyOf } from '../ledger/index.mts';
import { LedgerClosedItem } from '../ledger/ledger-closed-item.mts';

/**
 * Owns the fix and blocking findings of a pull request's earlier review rounds whose threads are
 * still unresolved, and holds a later round's event at `REQUEST_CHANGES` while any remain, never on
 * the viewer's own pull request.
 *
 * The reviewer decided that a later round never approves past an earlier fix or blocking finding
 * the author left unanswered. Only a thread still unresolved counts, whoever resolved the others.
 */
export class OpenEarlierFindings implements IOpenEarlierFindings {
  readonly #options: OpenEarlierFindingsOptions;
  readonly #count = new Lazy((): number => {
    if (this.#options.isOwnPullRequest) {
      return 0;
    }
    const unresolved = new Set(
      this.#options.threads.flatMap(({ id, isResolved }) => (isResolved ? [] : [id])),
    );
    return this.#options.closed.filter(item => {
      const { postedStub } = LedgerClosedItem.of(item);
      return (
        postedStub !== null &&
        postedStub.location !== null &&
        unresolved.has(postedStub.location.threadId) &&
        OpenEarlierFindings.#requestsChanges(postedStub)
      );
    }).length;
  });

  private constructor(options: OpenEarlierFindingsOptions) {
    this.#options = options;
  }

  public get count(): number {
    return this.#count.value;
  }

  static #requestsChanges(stub: PostedStub): boolean {
    switch (stub.origin) {
      case ItemOrigin.Human:
        return false;
      case ItemOrigin.Migrated:
        return FeedbackItem.severityRequestsChanges(stub.severity);
      case ItemOrigin.Review:
        if (stub.item !== undefined) {
          return FeedbackItem.of(stub.item).requestsChanges;
        }
        return stub.severity !== undefined && FeedbackItem.severityRequestsChanges(stub.severity);
    }
  }

  public static of(options: OpenEarlierFindingsOptions): OpenEarlierFindings {
    return new OpenEarlierFindings(options);
  }

  public static read({
    coordinates,
    github,
    readLedger,
  }: OpenEarlierFindingsReadOptions): OpenEarlierFindingsReading {
    const { failure, ledger } = readLedger(ledgerKeyOf(coordinates));
    const { data, error } = github.getReviewState(coordinates);
    if (error !== undefined) {
      return { failure, findings: { error } };
    }
    return {
      failure,
      findings: {
        data: OpenEarlierFindings.of({
          closed: ledger.record.closed,
          isOwnPullRequest: data.author === data.viewer,
          threads: data.threads,
        }),
      },
    };
  }

  public heldEventOf(event: FeedbackReviewEvent): FeedbackReviewEvent {
    switch (event) {
      case FeedbackReviewEvent.Approve:
        return this.count > 0 ? FeedbackReviewEvent.RequestChanges : FeedbackReviewEvent.Approve;
      case FeedbackReviewEvent.RequestChanges:
        return FeedbackReviewEvent.RequestChanges;
    }
  }
}

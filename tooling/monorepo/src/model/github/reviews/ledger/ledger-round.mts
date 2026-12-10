import type { RoundState } from './enums.mts';
import type { HistoryEvent, Round } from './types/index.mts';

import { Lazy } from '../../../base/lazy.mts';
import { Model } from '../../../base/model.mts';

import { PublishStateOfPostMode, StartStateOfPostMode } from './constants.mts';
import { HistoryKind, RoundStateOfHistoryKind } from './enums.mts';

/**
 * Owns one round of a review ledger, the events its history records and the state they leave it in.
 */
export class LedgerRound extends Model<Round> {
  readonly #foldedState = new Lazy(
    (): RoundState => this.raw.history.reduce(LedgerRound.#stateAfter, this.raw.state),
  );
  readonly #historyKinds = new Lazy((): readonly HistoryKind[] =>
    this.raw.history.map(({ kind }) => kind),
  );

  private constructor(round: Round) {
    super(round);
  }

  public get data(): Round {
    return this.raw;
  }

  /**
   * The state the round's history leaves it in.
   */
  public get foldedState(): RoundState {
    return this.#foldedState.value;
  }

  /**
   * The kinds of the round's history events, in order.
   */
  public get historyKinds(): readonly HistoryKind[] {
    return this.#historyKinds.value;
  }

  static #fieldsAfter(event: HistoryEvent): Partial<Round> {
    switch (event.kind) {
      case HistoryKind.AdoptedFromOutsideReview:
      case HistoryKind.Closed:
      case HistoryKind.HeadMoved:
      case HistoryKind.ItemsAdded:
      case HistoryKind.ItemsFoldedIn:
      case HistoryKind.Migrated:
      case HistoryKind.Posting:
      case HistoryKind.PostingFailed:
      case HistoryKind.Reconciled:
      case HistoryKind.Replied:
      case HistoryKind.RoundStarted:
      case HistoryKind.Superseded:
      case HistoryKind.Withheld:
        return {};
      case HistoryKind.CompositionRecorded:
        return { composition: event.composition };
      case HistoryKind.PendingCreated:
      case HistoryKind.PendingRebuilt:
        return { githubReviewId: event.githubReviewId };
      case HistoryKind.Published:
        return { post: event.post };
      case HistoryKind.Rebased:
        return { prPatchId: event.newPatchId, reviewedHeadSha: event.newHeadSha };
      case HistoryKind.Submitted:
        return { event: event.event, githubReviewId: event.githubReviewId };
    }
  }

  static #stateAfter(state: RoundState, event: HistoryEvent): RoundState {
    switch (event.kind) {
      case HistoryKind.AdoptedFromOutsideReview:
      case HistoryKind.Closed:
      case HistoryKind.CompositionRecorded:
      case HistoryKind.HeadMoved:
      case HistoryKind.ItemsAdded:
      case HistoryKind.ItemsFoldedIn:
      case HistoryKind.PendingCreated:
      case HistoryKind.PendingRebuilt:
      case HistoryKind.Posting:
      case HistoryKind.PostingFailed:
      case HistoryKind.Rebased:
      case HistoryKind.Reconciled:
      case HistoryKind.Replied:
      case HistoryKind.Submitted:
      case HistoryKind.Superseded:
      case HistoryKind.Withheld:
        return RoundStateOfHistoryKind[event.kind] ?? state;
      case HistoryKind.Migrated:
        return state;
      case HistoryKind.Published:
        return PublishStateOfPostMode[event.post];
      case HistoryKind.RoundStarted:
        return StartStateOfPostMode[event.post];
    }
  }

  public static of(round: Round): LedgerRound {
    return new LedgerRound(round);
  }

  /**
   * Appends an event to the round's history and applies its effect on the round.
   */
  public withEvent(event: HistoryEvent): LedgerRound {
    const next = LedgerRound.of({
      ...this.raw,
      ...LedgerRound.#fieldsAfter(event),
      history: [...this.raw.history, event],
    });
    return LedgerRound.of({ ...next.data, state: next.foldedState });
  }
}

import type { Result } from '@tooling/lib/errors';

import type { ReviewLead } from '../feedback/model.mts';
import type { ReAnchorScoring } from '../re-anchoring/index.mts';
import type { CompositionRecord } from '../types.mts';
import type { PostMode, WithholdReason } from './enums.mts';
import type {
  Anchor,
  BodyItemsRemoval,
  ClosedPullRequestState,
  ClosedStatus,
  DropRequest,
  EditedCommentTarget,
  Hash,
  HistoryEvent,
  ItemKey,
  ItemlessSubmission,
  LedgerChangesData,
  LedgerContext,
  NewLedgerItem,
  NewWriteEvent,
  PendingItem,
  PendingJoin,
  PendingRebuild,
  Publication,
  ReAnchoredOptions,
  ReviewLedgerRecord,
  RoundEventContext,
  RoundId,
  RoundStart,
  Supersession,
  WriteEvent,
} from './types/index.mts';

import {
  ReviewWriteClass,
  ReviewWriteTargetKind,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { ReAnchorScore } from '../re-anchoring/index.mts';

import { WithholdReasonOfClosedState } from './constants.mts';
import {
  ClosedState,
  DropReason,
  HistoryKind,
  PendingState,
  PublicationRoute,
  RoundState,
  WriteState,
} from './enums.mts';
import { IllegalTransition, MissingOverrulingName } from './errors/index.mts';
import { contentHashOf, itemBodyFileOf } from './items.mts';
import { LedgerChanges } from './ledger-changes.mts';
import { LedgerClosedItem } from './ledger-closed-item.mts';
import { LedgerPendingItem } from './ledger-pending-item.mts';
import { LedgerPostedStub } from './ledger-posted-stub.mts';
import { LedgerRecord } from './ledger-record.mts';
import { LedgerRound } from './ledger-round.mts';
import {
  ItemMove,
  ItemMoveSources,
  LedgerTransitions,
  noEvents,
  RoundMove,
  RoundMoveSources,
} from './transitions.mts';

const publishedEventOf = (
  publication: Publication,
  { base, items }: RoundEventContext,
): HistoryEvent => {
  switch (publication.route) {
    case PublicationRoute.Reply:
      return { ...base, items, kind: HistoryKind.Replied };
    case PublicationRoute.Review:
      return {
        ...base,
        event: publication.event,
        githubReviewId: publication.githubReviewId,
        items,
        kind: HistoryKind.Submitted,
      };
  }
};

const reAnchoredOf = (
  anchor: Anchor,
  scoring: ReAnchorScoring,
  { headSha }: ReAnchoredOptions,
): Anchor => {
  switch (scoring.score) {
    case ReAnchorScore.Holds:
      return { ...anchor, headSha, path: scoring.path };
    case ReAnchorScore.Moved:
      return { ...anchor, headSha, line: scoring.line, path: scoring.path };
    case ReAnchorScore.Outdated:
      return { ...anchor, outdated: true };
  }
};

const droppedStatusOf = (...[reason, overruledBy]: DropRequest): ClosedStatus => {
  switch (reason) {
    case DropReason.AnchorGone:
    case DropReason.Declined:
    case DropReason.Superseded:
      return { closedAs: ClosedState.Dropped, reason };
    case DropReason.Overruled:
      return { closedAs: ClosedState.Dropped, overruledBy, reason };
  }
};

const EditRetiringTargets = {
  [ReviewWriteTargetKind.Anchor]: false,
  [ReviewWriteTargetKind.Comment]: true,
  [ReviewWriteTargetKind.IssueComment]: true,
  [ReviewWriteTargetKind.Node]: true,
  [ReviewWriteTargetKind.None]: false,
  [ReviewWriteTargetKind.Review]: false,
  [ReviewWriteTargetKind.Thread]: false,
} as const satisfies Record<ReviewWriteTargetKind, boolean>;

const isSupersededEdit = (recorded: WriteEvent, event: WriteEvent): boolean =>
  event.writeClass === ReviewWriteClass.Edit &&
  event.state === WriteState.Posted &&
  EditRetiringTargets[event.target.kind] &&
  recorded.writeClass === ReviewWriteClass.Edit &&
  recorded.state === WriteState.Posted &&
  recorded.payloadHash !== event.payloadHash &&
  recorded.target.kind === event.target.kind &&
  recorded.target.id === event.target.id;

type CommandResult = Result<LedgerChangesData, IllegalTransition>;

type DropResult = Result<LedgerChangesData, IllegalTransition | MissingOverrulingName>;

/**
 * Computes the ledger changes each review ledger command makes, or the move it refuses.
 */
export class LedgerCommands {
  readonly #context: LedgerContext;
  readonly #transitions: LedgerTransitions;

  private constructor(context: LedgerContext, transitions: LedgerTransitions) {
    this.#context = context;
    this.#transitions = transitions;
  }

  get #record(): ReviewLedgerRecord {
    return this.#context.changes.record;
  }

  public static of(context: LedgerContext): LedgerCommands {
    return new LedgerCommands(context, LedgerTransitions.of(context));
  }

  public addItems(id: RoundId, items: readonly NewLedgerItem[]): CommandResult {
    const { data, error } = this.#transitions.roundIn(id, RoundMove.AddItems);
    if (error) {
      return { error };
    }
    const keyed = LedgerRecord.of(this.#record).keyedItemsIn({ round: id, values: items });
    const record = LedgerRecord.of({
      ...this.#record,
      pending: [
        ...this.#record.pending,
        ...keyed.map(
          ([key, { anchor, body, source }]): PendingItem => ({
            anchor,
            bodyFile: itemBodyFileOf(key),
            contentHash: contentHashOf(body),
            key,
            round: id,
            state: PendingState.Drafted,
            ...source,
          }),
        ),
      ],
    }).withRoundEvent({
      event: {
        ...this.#transitions.baseOf(data),
        items: keyed.map(([key]) => key),
        kind: HistoryKind.ItemsAdded,
      },
      round: id,
    });
    return {
      data: LedgerChanges.of({ ...this.#context.changes, record: record.data }).withItemBodies(
        keyed.map(([key, { body }]) => [key, body] as const),
      ).data,
    };
  }

  public bodyItemsRemoved({ githubReviewId, items }: BodyItemsRemoval): CommandResult {
    const bodyOnly = new Set(
      LedgerRecord.of(this.#record)
        .bodyOnlyItemsOf(githubReviewId)
        .map(({ key }) => key),
    );
    const blocked = items.find(key => !bodyOnly.has(key));
    if (blocked !== undefined) {
      return {
        error: new IllegalTransition({
          from:
            this.#record.pending.find(({ key }) => key === blocked)?.state ??
            this.#record.closed.find(({ key }) => key === blocked)?.closedAs ??
            null,
          item: blocked,
          move: ItemMove.RemoveFromBody,
        }),
      };
    }
    const requested = new Set(items);
    const at = this.#transitions.now;
    const record = this.#record.pending.reduce(
      (current, item) =>
        requested.has(item.key)
          ? current.withPendingItemClosed(LedgerPendingItem.of(item).deletedOnGithub(at))
          : current,
      LedgerRecord.of({
        ...this.#record,
        closed: this.#record.closed.map(item => {
          const { postedStub } = LedgerClosedItem.of(item);
          return requested.has(item.key) && postedStub !== null
            ? LedgerPostedStub.of(postedStub).deletedOnGithub(at)
            : item;
        }),
      }),
    );
    return {
      data: items.reduce(
        (changes, key) => changes.withItemBodyRemoved(key),
        LedgerChanges.of({ ...this.#context.changes, record: record.data }),
      ).data,
    };
  }

  /**
   * Computes the change that records the pull request closing, on every round that can still close
   * and on the record itself, withholding every drafted item as merged or closed, as the pull
   * request concluded.
   *
   * The close is refused where the ledger has rounds and none of them can close.
   */
  public close(pullRequestState: ClosedPullRequestState): CommandResult {
    const closable = this.#record.rounds.filter(round =>
      RoundMoveSources[RoundMove.Close].some(source => source === round.state),
    );
    const latest = this.#record.rounds.at(-1);
    if (latest !== undefined && closable.length === 0) {
      return {
        error: new IllegalTransition({
          from: latest.state,
          move: RoundMove.Close,
          round: latest.id,
        }),
      };
    }
    const drafted = this.#record.pending.filter(item => item.state === PendingState.Drafted);
    const withheld = this.#transitions.withEventsPerRound(
      drafted.reduce(
        (record, item) =>
          record.withPendingItemReplaced(
            LedgerPendingItem.of(item).withStatus({
              reason: WithholdReasonOfClosedState[pullRequestState],
              state: PendingState.Withheld,
            }),
          ),
        LedgerRecord.of(this.#record),
      ).data,
      {
        eventsOf: ({ base, items }) => [
          {
            ...base,
            items,
            kind: HistoryKind.Withheld,
            reason: WithholdReasonOfClosedState[pullRequestState],
          },
        ],
        items: drafted,
      },
    );
    const record = closable.reduce(
      (current, round) =>
        current.withRoundEvent({
          event: { ...this.#transitions.baseOf(round), kind: HistoryKind.Closed, pullRequestState },
          round: round.id,
        }),
      LedgerRecord.of(withheld),
    );
    return {
      data: {
        ...this.#context.changes,
        record: { ...record.data, closedAt: this.#transitions.now },
      },
    };
  }

  public commentDeleted({ id, kind }: EditedCommentTarget): CommandResult {
    switch (kind) {
      case ReviewWriteTargetKind.Comment:
        break;
      case ReviewWriteTargetKind.IssueComment:
        return { data: this.#context.changes };
    }
    const at = this.#transitions.now;
    const record = this.#record.pending.reduce(
      (current, item) =>
        item.githubCommentId === id
          ? current.withPendingItemClosed(LedgerPendingItem.of(item).deletedOnGithub(at))
          : current,
      LedgerRecord.of({
        ...this.#record,
        closed: this.#record.closed.map(item => {
          const { postedStub } = LedgerClosedItem.of(item);
          return postedStub !== null && postedStub.location?.commentId === id
            ? LedgerPostedStub.of(postedStub).deletedOnGithub(at)
            : item;
        }),
      }),
    );
    return { data: { ...this.#context.changes, record: record.data } };
  }

  public defer(items: readonly ItemKey[], followUp: string): CommandResult {
    return this.#transitions.closedItems({
      eventsOf: noEvents,
      items,
      move: ItemMove.Defer,
      removesBody: false,
      statusOf: () => ({ closedAs: ClosedState.DeferredToFollowUp, followUp }),
    });
  }

  public drop(items: readonly ItemKey[], ...request: DropRequest): DropResult {
    if (request[0] === DropReason.Overruled && request[1].trim() === '') {
      const unnamed = this.#record.pending.find(({ key }) => items.includes(key));
      if (unnamed !== undefined) {
        return { error: new MissingOverrulingName({ item: unnamed.key }) };
      }
    }
    return this.#transitions.closedItems({
      eventsOf: noEvents,
      items,
      move: ItemMove.Drop,
      removesBody: true,
      statusOf: () => droppedStatusOf(...request),
    });
  }

  public fixedBeforePost(items: readonly ItemKey[]): CommandResult {
    return this.#transitions.closedItems({
      eventsOf: noEvents,
      items,
      move: ItemMove.FixBeforePost,
      removesBody: true,
      statusOf: () => ({ closedAs: ClosedState.FixedBeforePost }),
    });
  }

  public joinedPending({ comments, githubReviewId }: PendingJoin): CommandResult {
    const commentIds = Object.fromEntries(
      comments.map(({ githubCommentId, item }) => [item, githubCommentId]),
    );
    return this.#transitions.movedStatus({
      eventsOf: ({ base, round }) =>
        round.githubReviewId === githubReviewId
          ? []
          : [{ ...base, githubReviewId, kind: HistoryKind.PendingCreated }],
      items: comments.map(({ item }) => item),
      move: ItemMove.JoinPending,
      statusOf: ({ key }) => ({
        githubCommentId: commentIds[key],
        state: PendingState.OnGithubPending,
      }),
    });
  }

  /**
   * Computes the change that returns the items of a pending review being deleted to drafts,
   * refusing a posting item unless the review carries it in its body alone.
   */
  public pendingRebuilt({ githubReviewId, items }: PendingRebuild): CommandResult {
    const requested = new Set(items);
    const inFlight = this.#record.pending.find(item => {
      if (!requested.has(item.key)) {
        return false;
      }
      switch (item.state) {
        case PendingState.Drafted:
        case PendingState.OnGithubPending:
        case PendingState.Withheld:
          return false;
        case PendingState.Posting:
          return LedgerRecord.of(this.#record).carryingReviewIdOf(item) !== githubReviewId;
      }
    });
    if (inFlight !== undefined) {
      return {
        error: new IllegalTransition({
          from: inFlight.state,
          item: inFlight.key,
          move: ItemMove.Rebuild,
        }),
      };
    }
    return this.#transitions.movedStatus({
      eventsOf: ({ base, items: keys }) => [
        { ...base, githubReviewId, items: keys, kind: HistoryKind.PendingRebuilt },
      ],
      items,
      move: ItemMove.Rebuild,
      statusOf: () => ({ state: PendingState.Drafted }),
    });
  }

  public posted(publication: Publication): CommandResult {
    const locations = Object.fromEntries(
      publication.items.map(({ item, location }) => [item, location]),
    );
    return this.#transitions.closedItems({
      eventsOf: context => [publishedEventOf(publication, context)],
      items: publication.items.map(({ item }) => item),
      move: ItemMove.Post,
      removesBody: false,
      statusOf: ({ key }) => ({
        closedAs: ClosedState.Posted,
        githubReviewId: publication.githubReviewId,
        location: locations[key],
        replyState: null,
      }),
    });
  }

  /**
   * Computes the change that moves items to posting under a payload hash, recording which of them
   * the review carries in its body alone, with no inline comment of their own.
   */
  public posting(
    items: readonly ItemKey[],
    payloadHash: Hash,
    bodyOnlyItems: readonly ItemKey[] = [],
  ): CommandResult {
    return this.#transitions.movedStatus({
      eventsOf: ({ base, items: keys }) => {
        const moved = new Set(keys);
        return [
          {
            ...base,
            bodyOnlyItems: bodyOnlyItems.filter(key => moved.has(key)),
            items: keys,
            kind: HistoryKind.Posting,
            payloadHash,
          },
        ];
      },
      items,
      move: ItemMove.StartPosting,
      statusOf: () => ({ payloadHash, state: PendingState.Posting }),
    });
  }

  /**
   * Computes the change that returns the items of a post that never reached GitHub, or that GitHub
   * refused, to drafts, so they can be posted again.
   *
   * The move is refused where an item is posting under another payload hash, which a later post
   * claimed, so only the refused attempt is unwound.
   */
  public postingFailed(items: readonly ItemKey[], payloadHash: Hash): CommandResult {
    const requested = new Set(items);
    const otherPost = this.#record.pending.find(
      item =>
        requested.has(item.key) &&
        item.state === PendingState.Posting &&
        item.payloadHash !== payloadHash,
    );
    if (otherPost !== undefined) {
      return {
        error: new IllegalTransition({
          from: otherPost.state,
          item: otherPost.key,
          move: ItemMove.FailPosting,
        }),
      };
    }
    return this.#transitions.movedStatus({
      eventsOf: ({ base, items: keys }) => [
        { ...base, items: keys, kind: HistoryKind.PostingFailed, payloadHash },
      ],
      items,
      move: ItemMove.FailPosting,
      statusOf: () => ({ state: PendingState.Drafted }),
    });
  }

  public publish(id: RoundId, post: Exclude<PostMode, typeof PostMode.None>): CommandResult {
    const { data, error } = this.#transitions.roundIn(id, RoundMove.Publish);
    if (error) {
      return { error };
    }
    const record = LedgerRecord.of(this.#record).withRoundEvent({
      event: { ...this.#transitions.baseOf(data), kind: HistoryKind.Published, post },
      round: id,
    });
    return { data: { ...this.#context.changes, record: record.data } };
  }

  /**
   * Computes the change that moves each scored item's anchor to the line and path its scoring
   * found at the given head, or marks the anchor outdated where the scoring found none.
   */
  public reAnchored(
    scorings: readonly ReAnchorScoring[],
    options: ReAnchoredOptions,
  ): LedgerChangesData {
    const scoringOf = new Map(scorings.map(scoring => [scoring.key, scoring]));
    const pending = this.#record.pending.map(item => {
      if (item.anchor === null) {
        return item;
      }
      const scoring = scoringOf.get(item.key);
      if (scoring === undefined) {
        return item;
      }
      return { ...item, anchor: reAnchoredOf(item.anchor, scoring, options) };
    });
    return { ...this.#context.changes, record: { ...this.#record, pending } };
  }

  /**
   * Computes the change that sets a round's composition, replacing any composition the round
   * recorded before rather than merging with it.
   */
  public recordComposition(id: RoundId, composition: CompositionRecord): CommandResult {
    const { data, error } = this.#transitions.roundIn(id, RoundMove.RecordComposition);
    if (error) {
      return { error };
    }
    const record = LedgerRecord.of(this.#record).withRoundEvent({
      event: {
        ...this.#transitions.baseOf(data),
        composition,
        kind: HistoryKind.CompositionRecorded,
      },
      round: id,
    });
    return { data: { ...this.#context.changes, record: record.data } };
  }

  /**
   * Computes the change that sets a round's lead section, replacing any lead section the round
   * recorded before.
   */
  public recordLead(id: RoundId, lead: ReviewLead): LedgerChangesData {
    return {
      ...this.#context.changes,
      record: {
        ...this.#record,
        rounds: this.#record.rounds.map(round => (round.id === id ? { ...round, lead } : round)),
      },
    };
  }

  /**
   * Computes the change that records a write to GitHub, replacing the write recorded before under
   * the same payload hash.
   *
   * A posted edit of a comment also drops that comment's earlier posted edits under any other
   * payload hash.
   */
  public recordWrite(write: NewWriteEvent): LedgerChangesData {
    const event: WriteEvent = {
      ...write,
      at: this.#transitions.now,
      session: this.#context.sessionId,
    };
    const recordedWrites = this.#record.writes.some(
      ({ payloadHash }) => payloadHash === write.payloadHash,
    )
      ? this.#record.writes.map(recorded =>
          recorded.payloadHash === write.payloadHash ? event : recorded,
        )
      : [...this.#record.writes, event];
    const writes = recordedWrites.filter(recorded => !isSupersededEdit(recorded, event));
    return { ...this.#context.changes, record: { ...this.#record, writes } };
  }

  public release(items: readonly ItemKey[]): CommandResult {
    return this.#transitions.movedStatus({
      eventsOf: noEvents,
      items,
      move: ItemMove.Release,
      statusOf: () => ({ state: PendingState.Drafted }),
    });
  }

  public startRound(start: RoundStart): LedgerChangesData {
    const round = LedgerRound.of({
      ...start,
      composition: null,
      event: null,
      githubReviewId: null,
      history: [],
      id: `r${this.#record.rounds.length + 1}`,
      state: RoundState.Forming,
      texts: null,
    }).withEvent({
      at: this.#transitions.now,
      headSha: start.reviewedHeadSha,
      kind: HistoryKind.RoundStarted,
      mode: start.mode,
      post: start.post,
      session: this.#context.sessionId,
    });
    return {
      ...this.#context.changes,
      record: { ...this.#record, closedAt: null, rounds: [...this.#record.rounds, round.data] },
    };
  }

  /**
   * Computes the change that records a review submitted on a round with an event and none of the
   * round's items.
   */
  public submittedWithoutItems(
    id: RoundId,
    { event, githubReviewId }: ItemlessSubmission,
  ): CommandResult {
    const { data, error } = this.#transitions.roundIn(id, RoundMove.AddItems);
    if (error) {
      return { error };
    }
    const record = LedgerRecord.of(this.#record).withRoundEvent({
      event: {
        ...this.#transitions.baseOf(data),
        event,
        githubReviewId,
        items: [],
        kind: HistoryKind.Submitted,
      },
      round: id,
    });
    return { data: { ...this.#context.changes, record: record.data } };
  }

  public supersede(id: RoundId, { by }: Supersession): CommandResult {
    const earlier = this.#transitions.roundIn(id, RoundMove.Supersede);
    if (earlier.error) {
      return { error: earlier.error };
    }
    const later = this.#transitions.roundIn(by, RoundMove.TakeFoldedItems);
    if (later.error) {
      return { error: later.error };
    }
    if (this.#record.rounds.indexOf(later.data) <= this.#record.rounds.indexOf(earlier.data)) {
      return {
        error: new IllegalTransition({
          from: later.data.state,
          move: RoundMove.TakeFoldedItems,
          round: by,
        }),
      };
    }
    const folding = this.#record.pending.filter(item => item.round === id);
    const blocked = folding.find(
      item => !ItemMoveSources[ItemMove.FoldIn].some(source => source === item.state),
    );
    if (blocked !== undefined) {
      return {
        error: new IllegalTransition({
          from: blocked.state,
          item: blocked.key,
          move: ItemMove.FoldIn,
        }),
      };
    }
    const record = LedgerRecord.of({
      ...this.#record,
      pending: this.#record.pending.map(item =>
        item.round === id ? { ...item, round: by } : item,
      ),
    })
      .withRoundEvent({
        event: {
          ...this.#transitions.baseOf(earlier.data),
          kind: HistoryKind.Superseded,
          laterRound: by,
        },
        round: id,
      })
      .withRoundEvent({
        event: {
          ...this.#transitions.baseOf(later.data),
          from: id,
          items: folding.map(({ key }) => key),
          kind: HistoryKind.ItemsFoldedIn,
        },
        round: by,
      });
    return { data: { ...this.#context.changes, record: record.data } };
  }

  public withhold(items: readonly ItemKey[], reason: WithholdReason): CommandResult {
    return this.#transitions.movedStatus({
      eventsOf: ({ base, items: keys }) => [
        { ...base, items: keys, kind: HistoryKind.Withheld, reason },
      ],
      items,
      move: ItemMove.Withhold,
      statusOf: () => ({ reason, state: PendingState.Withheld }),
    });
  }
}

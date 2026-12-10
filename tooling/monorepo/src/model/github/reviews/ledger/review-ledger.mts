import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

import { DateTime as LuxonDateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';

import type { ReviewLead } from '../feedback/model.mts';
import type { FeedbackItemRecord } from '../feedback/types.mts';
import type { ReAnchorItem, ReAnchorScoring } from '../re-anchoring/index.mts';
import type { CompositionRecord } from '../types.mts';
import type {
  PostMode,
  ReadOnlyLedgerAvailability,
  ReviewBodyRecord,
  RoundState,
  WithholdReason,
} from './enums.mts';
import type { LedgerBusy, LedgerLockNotHeld, MissingOverrulingName } from './errors/index.mts';
import type {
  BodyItemsRemoval,
  ClosedPullRequestState,
  CommentPlacementLookup,
  DropRequest,
  DuplicateItem,
  EditedCommentTarget,
  GithubSnapshot,
  Hash,
  IsPostedBodyOptions,
  ItemKey,
  ItemlessSubmission,
  ItemPlacement,
  LedgerChangesData,
  LedgerDelta,
  LedgerKey,
  LedgerLock,
  LedgerReconciliation,
  NewLedgerItem,
  NewWriteEvent,
  NotOnGitHubReason,
  PendingItem,
  PendingJoin,
  PendingRebuild,
  PostedItem,
  PostedLocation,
  PostedStub,
  Publication,
  ReadinessInput,
  ReAnchoredOptions,
  ReviewBodyLookup,
  ReviewedComment,
  ReviewLedgerDependencies,
  ReviewLedgerLocation,
  ReviewLedgerPayloadLookup,
  ReviewLedgerRecord,
  ReviewLedgerRepositoryLookup,
  Round,
  RoundId,
  RoundStart,
  RoundTexts,
  SentReviewComment,
  Sha,
  Supersession,
  Timestamp,
  WriteEvent,
} from './types/index.mts';
import type { DateTime } from 'luxon';

import { Paths } from '../../../../config/paths.mts';
import { LedgerRetentionDays } from '../../../../config/pull-requests/ledger.mts';
import {
  ReviewWriteClass,
  ReviewWriteTargetKind,
} from '../../../../config/pull-requests/review-write-classes.mts';
import { ReviewComposition } from '../composition.mts';
import {
  FeedbackPlacement,
  ReviewItemIdPrefix,
  ReviewRowIdSeparator,
} from '../feedback/constants.mts';
import { FeedbackItem } from '../feedback/feedback-item.mts';

import { LedgerCommands } from './commands.mts';
import {
  DiffSide,
  HistoryKind,
  ItemOrigin,
  LedgerAvailability,
  PendingState,
  ReplyStateKind,
  WriteState,
} from './enums.mts';
import {
  IllegalTransition,
  LedgerConflict,
  LedgerHasPendingItems,
  LedgerQuarantinedNow,
  LedgerReadOnly,
  LedgerUnreadable,
} from './errors/index.mts';
import { LedgerClosedItem } from './ledger-closed-item.mts';
import { LedgerRecord } from './ledger-record.mts';
import { LedgerRound } from './ledger-round.mts';
import { IsOnGitHubOfState, NotOnGitHubChecks } from './not-on-github.mts';
import { PostedBodies } from './posted-bodies.mts';
import { isProcessAlive } from './process-liveness.mts';
import { LedgerReconciler } from './reconcile.mts';
import { DiskLedgerStore, emptyLedgerRecordOf, isSystemError, roundTextFilesOf } from './store.mts';
import { RoundMove, RoundMoveSources } from './transitions.mts';

/**
 * Defines whether the author is ready for another review round.
 */
export const Readiness = Object.freeze({
  NotReady: 'not-ready',
  Ready: 'ready',
  Unknown: 'unknown',
} as const);

export type Readiness = (typeof Readiness)[keyof typeof Readiness];

const ReadinessPrecedence = {
  [Readiness.NotReady]: 1,
  [Readiness.Ready]: 0,
  [Readiness.Unknown]: 2,
} as const satisfies Record<Readiness, number>;

const IsReAnchoredOfPendingState = {
  [PendingState.Drafted]: true,
  [PendingState.OnGithubPending]: true,
  [PendingState.Posting]: false,
  [PendingState.Withheld]: true,
} as const satisfies Record<PendingState, boolean>;

const IsQuarantineClearableOfAvailability = {
  [LedgerAvailability.Absent]: true,
  [LedgerAvailability.Newer]: false,
  [LedgerAvailability.Present]: true,
  [LedgerAvailability.Quarantined]: false,
  [LedgerAvailability.Unreadable]: false,
} as const satisfies Record<LedgerAvailability, boolean>;

const IsReAnchoredOfSide = {
  [DiffSide.Left]: false,
  [DiffSide.Right]: true,
} as const satisfies Record<DiffSide, boolean>;

/**
 * Defines how a ledger stands against what GitHub last reported.
 */
export const LedgerSyncStatus = Object.freeze({
  Diverged: 'diverged',
  InSync: 'in-sync',
  Stale: 'stale',
} as const);

export type LedgerSyncStatus = (typeof LedgerSyncStatus)[keyof typeof LedgerSyncStatus];

/**
 * Defines what pruning did with a ledger it was allowed to consider.
 */
export const PruneOutcome = Object.freeze({ Removed: 'removed', Retained: 'retained' } as const);

export type PruneOutcome = (typeof PruneOutcome)[keyof typeof PruneOutcome];

const ReadinessOfReplyState = {
  [ReplyStateKind.Addressed]: Readiness.Ready,
  [ReplyStateKind.Open]: Readiness.NotReady,
  [ReplyStateKind.Resolved]: Readiness.Ready,
} as const satisfies Record<ReplyStateKind, Readiness>;

interface LedgerState {
  readonly availability: LedgerAvailability;
  readonly changes: LedgerChangesData;
  readonly dependencies: ReviewLedgerDependencies;
  readonly roundTexts: ReadonlyMap<RoundId, RoundTexts>;
  readonly storedRevision: null | number;
}

type LedgerSource = Pick<LedgerState, 'availability' | 'dependencies'>;

type LedgerResult = Result<ReviewLedger, IllegalTransition>;

/**
 * Defines the ledger after items were offered to a round, with the keys of the items that call
 * added and of every item offered.
 */
export interface OfferedItems {
  /**
   * The keys of the items this call added, as opposed to the ones the round already held.
   */
  readonly added: readonly ItemKey[];
  /**
   * The key of each offered item the round already held or this call added, in offer order, with
   * no key for an offered finding already adopted into the round.
   */
  readonly keys: readonly ItemKey[];
  /**
   * The ledger once the call added its items.
   */
  readonly ledger: ReviewLedger;
}

type DropLedgerResult = Result<ReviewLedger, IllegalTransition | MissingOverrulingName>;

const instantOf = (timestamp: Timestamp): DateTime =>
  LuxonDateTime.fromISO(timestamp, { zone: 'utc' });

const CreatingWriteClasses = Object.freeze({
  [ReviewWriteTargetKind.Comment]: ReviewWriteClass.Reply,
  [ReviewWriteTargetKind.IssueComment]: ReviewWriteClass.Comment,
} as const satisfies Record<EditedCommentTarget['kind'], WriteEvent['writeClass']>);

const isPostedEditOf = (write: WriteEvent, target: EditedCommentTarget): boolean =>
  write.state === WriteState.Posted &&
  write.writeClass === ReviewWriteClass.Edit &&
  write.target.kind === target.kind &&
  write.target.id === target.id;

const isPostedCreationOf = (write: WriteEvent, target: EditedCommentTarget): boolean =>
  write.state === WriteState.Posted &&
  write.writeClass === CreatingWriteClasses[target.kind] &&
  write.githubCommentId === target.id;

/**
 * Owns one pull request's review ledger: its rounds and items, their moves, its one-off writes, and
 * its reconciliation against GitHub. It also finds the ledger of a repository that records a given
 * payload.
 *
 * Reading a ledger moves a corrupt file aside and leaves a marker in its place, so a read is not
 * free of writes. A read-only ledger, one written by a newer schema version or the unreadable
 * stand-in, is never saved: {@link ReviewLedger.save}, {@link ReviewLedger.prune} and
 * {@link ReviewLedger.recordWriteAndSave} refuse it with {@link LedgerReadOnly} before they touch
 * the store.
 */
export class ReviewLedger {
  readonly #state: LedgerState;

  private constructor(state: LedgerState) {
    this.#state = state;
  }

  /**
   * The state the ledger was found in when it was read.
   */
  public get availability(): LedgerAvailability {
    return this.#state.availability;
  }

  /**
   * The keys of the posting items a posted review carries in its body alone, with no comment of
   * their own.
   */
  public get carriedItemKeys(): Set<ItemKey> {
    return new Set(this.#carryingReviewIds.keys());
  }

  /**
   * The composition the latest live round recorded, read as no composition where no round is live.
   */
  public get composition(): ReviewComposition {
    return ReviewComposition.of(this.latestLiveRound?.composition ?? null);
  }

  public get hasLiveRound(): boolean {
    return this.latestLiveRound !== null;
  }

  /**
   * Whether the ledger may be saved, which neither a ledger from a newer schema version nor the
   * unreadable stand-in may, since the stand-in was never read from disk.
   *
   * @see {@link LedgerReadOnly} for why a ledger from a newer schema version is never saved.
   */
  public get isWritable(): boolean {
    return this.#readOnlyAvailability === null;
  }

  public get key(): LedgerKey {
    return {
      owner: this.record.owner,
      pullRequest: this.record.pullRequest,
      repository: this.record.repository,
    };
  }

  /**
   * The latest round a composition can still be recorded on, or null where none is.
   */
  public get latestLiveRound(): null | Round {
    return (
      this.record.rounds.findLast(round =>
        RoundMoveSources[RoundMove.RecordComposition].some(source => source === round.state),
      ) ?? null
    );
  }

  public get pendingItems(): readonly PendingItem[] {
    return this.record.pending;
  }

  /**
   * The path a corrupt ledger file was moved to, from which a person can recover it, or null where
   * none was moved. It stays set across reads and saves until the marker is removed.
   */
  public get quarantinedPath(): null | string {
    return this.record.quarantinedPath;
  }

  public get record(): ReviewLedgerRecord {
    return this.#state.changes.record;
  }

  /**
   * The ids of the GitHub reviews the ledger records writing, the pending reviews it created
   * included.
   */
  public get recordedReviewIds(): Set<number> {
    return new Set(
      this.record.writes
        .filter(write => write.writeClass === ReviewWriteClass.Review)
        .flatMap(({ githubCommentId }) => (githubCommentId === null ? [] : [githubCommentId])),
    );
  }

  public get reviewClaimedCommentIds(): ReadonlySet<number> {
    return LedgerRecord.of(this.record).reviewClaimedCommentIds;
  }

  public get revision(): number {
    return this.record.revision;
  }

  get #carryingReviewIds(): Map<ItemKey, number> {
    return new Map(
      this.record.pending.flatMap(item => {
        switch (item.state) {
          case PendingState.Drafted:
          case PendingState.OnGithubPending:
          case PendingState.Withheld:
            return [];
          case PendingState.Posting: {
            const reviewId = LedgerRecord.of(this.record).carryingReviewIdOf(item);
            return reviewId === null ? [] : [[item.key, reviewId] as const];
          }
        }
      }),
    );
  }

  get #commands(): LedgerCommands {
    return LedgerCommands.of({
      changes: this.#state.changes,
      now: this.#state.dependencies.now,
      sessionId: this.#state.dependencies.sessionId,
    });
  }

  get #postedBodies(): PostedBodies {
    return PostedBodies.of(this.record);
  }

  get #readOnlyAvailability(): null | ReadOnlyLedgerAvailability {
    switch (this.availability) {
      case LedgerAvailability.Absent:
      case LedgerAvailability.Present:
      case LedgerAvailability.Quarantined:
        return null;
      case LedgerAvailability.Newer:
      case LedgerAvailability.Unreadable:
        return this.availability;
    }
  }

  /**
   * The instant the ledger's retention period starts, or null where it has not started.
   *
   * A pull request closed unmerged can be reopened, so the close of an earlier round never starts
   * the retention period of a ledger whose pull request is live again.
   */
  get #retirementStart(): DateTime | null {
    const latest = this.record.rounds.at(-1);
    if (latest === undefined) {
      return this.record.closedAt === null ? null : instantOf(this.record.closedAt);
    }
    const closing = latest.history.findLast(event => event.kind === HistoryKind.Closed);
    return closing === undefined ? null : instantOf(closing.at);
  }

  static #acquired(
    key: LedgerKey,
    dependencies: ReviewLedgerDependencies,
  ): Result<LedgerLock, LedgerBusy | LedgerUnreadable> {
    try {
      return dependencies.store.acquire({ key, sessionId: dependencies.sessionId });
    } catch (error) {
      if (isSystemError(error)) {
        return {
          error: new LedgerUnreadable({ cause: error, key, reason: 'its lock cannot be taken.' }),
        };
      }
      throw error;
    }
  }

  static #duplicatesAmong<Item extends { readonly key: ItemKey }>(
    items: readonly Item[],
    isSame: (first: Item, second: Item) => boolean,
  ): DuplicateItem[] {
    return items.reduce<{ readonly duplicates: DuplicateItem[]; readonly originals: Item[] }>(
      ({ duplicates, originals }, item) => {
        const original = originals.find(candidate => isSame(candidate, item));
        return original === undefined
          ? { duplicates, originals: [...originals, item] }
          : { duplicates: [...duplicates, { kept: original.key, repeated: item.key }], originals };
      },
      { duplicates: [], originals: [] },
    ).duplicates;
  }

  static #emptyFrom(key: LedgerKey, source: LedgerSource): ReviewLedger {
    return new ReviewLedger({
      ...source,
      changes: { bodies: new Map(), record: emptyLedgerRecordOf(key), removedBodies: new Set() },
      roundTexts: new Map(),
      storedRevision: null,
    });
  }

  /**
   * Reports whether an offered item is the finding an adopted item was formed from.
   */
  static #isAdoptedAs(offered: NewLedgerItem, adopted: FeedbackItemRecord): boolean {
    switch (offered.source.origin) {
      case ItemOrigin.Human:
      case ItemOrigin.Migrated:
        return false;
      case ItemOrigin.Review:
        return FeedbackItem.of(offered.source.item).isSameFindingAs(FeedbackItem.of(adopted));
    }
  }

  /**
   * Reports whether an offered item is the finding a pending item was formed from.
   */
  static #isHeldAs(offered: NewLedgerItem, held: PendingItem): boolean {
    switch (held.origin) {
      case ItemOrigin.Human:
      case ItemOrigin.Migrated:
        return false;
      case ItemOrigin.Review:
        switch (offered.source.origin) {
          case ItemOrigin.Human:
          case ItemOrigin.Migrated:
            return false;
          case ItemOrigin.Review:
            return FeedbackItem.of(offered.source.item).isSameFindingAs(FeedbackItem.of(held.item));
        }
    }
  }

  static #isSentAs({ anchor, body }: ReviewedComment, sent: SentReviewComment): boolean {
    if (body !== sent.body) {
      return false;
    }
    switch (sent.subject) {
      case FeedbackPlacement.File:
        return anchor === null;
      case FeedbackPlacement.Line:
        return anchor?.path === sent.path && anchor.line === sent.line && anchor.side === sent.side;
    }
  }

  static #locationOf(comment: ReviewedComment | undefined): null | PostedLocation {
    if (comment === undefined || comment.placement === null) {
      return null;
    }
    return { commentId: comment.id, threadId: comment.placement.threadId };
  }

  static #placedCommentOf(
    comments: readonly ReviewedComment[],
    { githubCommentId, sent }: CommentPlacementLookup,
  ): ReviewedComment | undefined {
    if (githubCommentId !== undefined) {
      return comments.find(({ id }) => id === githubCommentId);
    }
    if (sent === undefined) {
      return undefined;
    }
    const matches = comments.filter(comment => ReviewLedger.#isSentAs(comment, sent));
    return matches.length === 1 ? matches.at(0) : undefined;
  }

  static #readinessOfStub(stub: PostedStub, answeredRowIds: ReadonlySet<string>): Readiness {
    if (stub.replyState !== null) {
      return ReadinessOfReplyState[stub.replyState.state];
    }
    if (stub.location !== null) {
      return Readiness.Unknown;
    }
    return answeredRowIds.has(
      `${ReviewItemIdPrefix}${stub.githubReviewId}${ReviewRowIdSeparator}${stub.key}`,
    )
      ? Readiness.Ready
      : Readiness.NotReady;
  }

  static #storedFrom(record: ReviewLedgerRecord, source: LedgerSource): ReviewLedger {
    return new ReviewLedger({
      ...source,
      changes: { bodies: new Map(), record, removedBodies: new Set() },
      roundTexts: new Map(),
      storedRevision: record.revision,
    });
  }

  private static readOnlyDependenciesOf(checkoutRoot: string): ReviewLedgerDependencies {
    const now = (): DateTime => LuxonDateTime.utc();
    return {
      now,
      sessionId: randomUUID(),
      store: DiskLedgerStore.at(join(checkoutRoot, Paths.store.data.path), {
        isProcessAlive,
        now,
        processId: process.pid,
      }),
    };
  }

  #applied<Failure extends Error>(
    result: Result<LedgerChangesData, Failure>,
  ): Result<ReviewLedger, Failure> {
    if (result.data === undefined) {
      return { error: result.error };
    }
    return { data: this.#next(result.data) };
  }

  /**
   * Lists the feedback items of the posted items adopted into a round, or into a round whose items
   * were folded into it.
   */
  #feedbackAdoptedInto(id: RoundId): FeedbackItemRecord[] {
    const rounds = this.#roundsFoldedInto(id);
    return this.record.closed.flatMap(item => {
      const { postedStub } = LedgerClosedItem.of(item);
      return postedStub?.item !== undefined && rounds.has(postedStub.round)
        ? [postedStub.item]
        : [];
    });
  }

  /**
   * Lists the round's pending items that an offered finding may be matched to, leaving out every
   * posting item that no posted review carries in its body alone.
   *
   * GitHub keeps no comment for a finding listed only in a review's body, so such an item stays
   * posting while its review is pending, and the recorded successful review write is the only proof
   * that it landed. Left unmatched, a repeat run would draft it again, and the pending review would
   * then have to be deleted and recreated.
   */
  #matchableItemsOf(id: RoundId): PendingItem[] {
    const carried = this.carriedItemKeys;
    return this.pendingItems.flatMap((item): PendingItem[] => {
      if (item.round !== id) {
        return [];
      }
      switch (item.state) {
        case PendingState.Drafted:
        case PendingState.OnGithubPending:
        case PendingState.Withheld:
          return [item];
        case PendingState.Posting:
          return carried.has(item.key) ? [item] : [];
      }
    });
  }

  #next(changes: LedgerChangesData): ReviewLedger {
    return new ReviewLedger({
      ...this.#state,
      changes: { ...changes, record: { ...changes.record, revision: this.record.revision + 1 } },
    });
  }

  #removeStored(stored: ReviewLedger): Result<PruneOutcome, LedgerConflict> {
    if (stored.quarantinedPath !== null) {
      return { data: PruneOutcome.Retained };
    }
    if (stored.#state.storedRevision !== this.revision) {
      return {
        error: new LedgerConflict({
          expectedRevision: this.revision,
          key: this.key,
          storedRevision: stored.#state.storedRevision,
        }),
      };
    }
    this.#state.dependencies.store.remove(this.key);
    return { data: PruneOutcome.Removed };
  }

  /**
   * Collects a round with every round whose items were folded into it, directly or through another
   * folded round.
   */
  #roundsFoldedInto(id: RoundId): Set<RoundId> {
    const rounds = new Set([id]);
    for (const folded of rounds) {
      const history = this.record.rounds.find(round => round.id === folded)?.history ?? [];
      for (const { from } of history.filter(event => event.kind === HistoryKind.ItemsFoldedIn)) {
        rounds.add(from);
      }
    }
    return rounds;
  }

  #textsOf(id: RoundId): null | RoundTexts {
    const round = this.record.rounds.find(candidate => candidate.id === id);
    if (round === undefined || round.texts === null) {
      return null;
    }
    return (
      this.#state.roundTexts.get(id) ?? this.#state.dependencies.store.readRoundTexts(this.key, id)
    );
  }

  /**
   * Clears a pull request's quarantine marker and returns the path the marker named, or null where
   * the ledger carried none. Where this call's own read is what moved a corrupt file aside, it
   * keeps the marker and refuses with {@link LedgerQuarantinedNow}.
   *
   * Call it only once the developer has checked on the pull request what is already posted,
   * because the marker is what refuses a repeat of an earlier post whose record went aside with
   * the corrupt file.
   */
  public static clearQuarantine(
    key: LedgerKey,
    dependencies: ReviewLedgerDependencies,
  ): Result<
    null | string,
    | LedgerBusy
    | LedgerConflict
    | LedgerLockNotHeld
    | LedgerQuarantinedNow
    | LedgerReadOnly
    | LedgerUnreadable
  > {
    return ReviewLedger.lockedWritable<
      null | string,
      LedgerConflict | LedgerLockNotHeld | LedgerQuarantinedNow | LedgerReadOnly | LedgerUnreadable
    >(key, dependencies, ledger => {
      if (ledger.quarantinedPath === null) {
        return { data: null };
      }
      if (!IsQuarantineClearableOfAvailability[ledger.availability]) {
        return {
          error: new LedgerQuarantinedNow({ key, quarantinedPath: ledger.quarantinedPath }),
        };
      }
      const saved = ledger
        .#next({
          ...ledger.#state.changes,
          record: { ...ledger.record, quarantinedPath: null },
        })
        .save();
      if (saved.error) {
        return { error: saved.error };
      }
      return { data: ledger.quarantinedPath };
    });
  }

  public static empty(key: LedgerKey, dependencies: ReviewLedgerDependencies): ReviewLedger {
    return ReviewLedger.#emptyFrom(key, {
      availability: LedgerAvailability.Absent,
      dependencies,
    });
  }

  /**
   * Runs a step over a pull request's ledger while holding the ledger's lock, and releases the lock
   * however the step ends.
   *
   * A lock another session holds is refused with {@link LedgerBusy}, and a lock that cannot be
   * taken at all with {@link LedgerUnreadable}.
   */
  public static locked<Data, Failure extends Error>(
    key: LedgerKey,
    dependencies: ReviewLedgerDependencies,
    run: (ledger: ReviewLedger) => Result<Data, Failure>,
  ): Result<Data, Failure | LedgerBusy | LedgerUnreadable> {
    const { error } = ReviewLedger.#acquired(key, dependencies);
    if (error) {
      return { error };
    }
    try {
      const ledger = ReviewLedger.read(key, dependencies);
      if (ledger.error) {
        return { error: ledger.error };
      }
      return run(ledger.data);
    } finally {
      dependencies.store.release({ key, sessionId: dependencies.sessionId });
    }
  }

  /**
   * Runs a step over a pull request's ledger while holding the ledger's lock, as
   * {@link ReviewLedger.locked} does, and refuses a read-only ledger with {@link LedgerReadOnly}
   * before the step runs.
   */
  public static lockedWritable<Data, Failure extends Error>(
    key: LedgerKey,
    dependencies: ReviewLedgerDependencies,
    run: (ledger: ReviewLedger) => Result<Data, Failure>,
  ): Result<Data, Failure | LedgerBusy | LedgerReadOnly | LedgerUnreadable> {
    return ReviewLedger.locked<Data, Failure | LedgerReadOnly>(key, dependencies, ledger => {
      const availability = ledger.#readOnlyAvailability;
      if (availability !== null) {
        return { error: new LedgerReadOnly({ availability, key }) };
      }
      return run(ledger);
    });
  }

  public static of(
    record: ReviewLedgerRecord,
    dependencies: ReviewLedgerDependencies,
  ): ReviewLedger {
    return ReviewLedger.#storedFrom(record, {
      availability: LedgerAvailability.Present,
      dependencies,
    });
  }

  public static read(
    key: LedgerKey,
    dependencies: ReviewLedgerDependencies,
  ): Result<ReviewLedger, LedgerUnreadable> {
    const { data, error } = dependencies.store.load({ key, sessionId: dependencies.sessionId });
    if (error) {
      return { error };
    }
    switch (data.availability) {
      case LedgerAvailability.Absent:
      case LedgerAvailability.Newer:
        return {
          data: ReviewLedger.#emptyFrom(key, { availability: data.availability, dependencies }),
        };
      case LedgerAvailability.Present:
        return { data: ReviewLedger.of(data.record, dependencies) };
      case LedgerAvailability.Quarantined:
        return {
          data: ReviewLedger.#storedFrom(data.record, {
            availability: LedgerAvailability.Quarantined,
            dependencies,
          }),
        };
    }
  }

  /**
   * Reads the stored ledger of a pull request in a checkout for a caller that never saves it, or an
   * empty ledger where none is stored.
   *
   * A corrupt stored file is moved aside as it is read, which needs the ledger's lock, so the read
   * fails as unreadable while another session holds that lock.
   */
  public static readFor({
    checkoutRoot,
    key,
  }: ReviewLedgerLocation): Result<ReviewLedger, LedgerUnreadable> {
    return ReviewLedger.read(key, ReviewLedger.readOnlyDependenciesOf(checkoutRoot));
  }

  /**
   * Reads the stored ledger of a pull request in a checkout for a caller that never saves it, or
   * returns the unreadable stand-in beside the read's failure where the read fails.
   */
  public static readForOrUnreadable({ checkoutRoot, key }: ReviewLedgerLocation): {
    readonly failure: LedgerUnreadable | null;
    readonly ledger: ReviewLedger;
  } {
    const dependencies = ReviewLedger.readOnlyDependenciesOf(checkoutRoot);
    const { data, error } = ReviewLedger.read(key, dependencies);
    if (error) {
      return { failure: error, ledger: ReviewLedger.unreadable(key, dependencies) };
    }
    return { failure: null, ledger: data };
  }

  /**
   * Reads a pull request's ledger, and refuses a read-only one with {@link LedgerReadOnly}.
   */
  public static readWritable(
    key: LedgerKey,
    dependencies: ReviewLedgerDependencies,
  ): Result<ReviewLedger, LedgerReadOnly | LedgerUnreadable> {
    const { data, error } = ReviewLedger.read(key, dependencies);
    if (error) {
      return { error };
    }
    const availability = data.#readOnlyAvailability;
    if (availability !== null) {
      return { error: new LedgerReadOnly({ availability, key }) };
    }
    return { data };
  }

  /**
   * Finds the ledger of a repository that records the payload with the given hash, as
   * {@link ReviewLedger.recordingPayload} does, over the ledgers a checkout stores and for a caller
   * that never saves them.
   *
   * The search reads every ledger of the repository, so it can move another pull request's corrupt
   * ledger aside where no other session holds that ledger's lock.
   */
  public static recordingFor({
    checkoutRoot,
    hash,
    repository,
  }: ReviewLedgerRepositoryLookup): Result<null | ReviewLedger, LedgerUnreadable> {
    return ReviewLedger.recordingPayload({
      dependencies: ReviewLedger.readOnlyDependenciesOf(checkoutRoot),
      hash,
      repository,
    });
  }

  /**
   * Finds the ledger of a repository that records the payload with the given hash, or null where
   * none does.
   *
   * A ledger that cannot be read is reported only where no readable ledger records the payload.
   * GitHub's comment-edit routes name no pull request, so the hash of an edit can be matched to its
   * ledger only by searching every ledger of the repository, and the search moves a corrupt ledger
   * aside as it reads it, where no other session holds that ledger's lock.
   */
  public static recordingPayload({
    dependencies,
    hash,
    repository,
  }: ReviewLedgerPayloadLookup): Result<null | ReviewLedger, LedgerUnreadable> {
    const reads = dependencies.store
      .keys(repository)
      .map(key => ReviewLedger.read(key, dependencies));
    const recording = reads
      .flatMap(({ data }) => (data?.recordsPayload(hash) === true ? [data] : []))
      .at(0);
    if (recording !== undefined) {
      return { data: recording };
    }
    const failure = reads.flatMap(({ error }) => (error === undefined ? [] : [error])).at(0);
    return failure === undefined ? { data: null } : { error: failure };
  }

  /**
   * Builds the empty stand-in for a pull request's ledger whose store cannot be read, whose
   * availability reports it as unreadable.
   *
   * By product decision, the review workflow keeps running where the ledger store cannot be read.
   */
  public static unreadable(key: LedgerKey, dependencies: ReviewLedgerDependencies): ReviewLedger {
    return ReviewLedger.#emptyFrom(key, {
      availability: LedgerAvailability.Unreadable,
      dependencies,
    });
  }

  public addItems(id: RoundId, items: readonly NewLedgerItem[]): LedgerResult {
    return this.#applied(this.#commands.addItems(id, items));
  }

  /**
   * Adds to a round only the offered items the round does not already hold, and returns the keys of
   * the items it added beside the key of each offered item the round holds or this call added, in
   * offer order.
   *
   * An offered finding already adopted into the round, or into a round whose items were folded into
   * it, is neither added nor keyed. Such a finding was posted by hand after GitHub's secondary rate
   * limit refused the recorded route. A finding the round's own review posted is added again.
   *
   * A run that stored its findings and stopped without posting offers them again on the next run,
   * and each repeat must not add a second copy. An item left in the posting state is never matched
   * unless a posted review carries it in its body alone, because any other posting item's write may
   * not have reached GitHub and the finding must then be posted again.
   */
  public addItemsOnce(
    id: RoundId,
    items: readonly NewLedgerItem[],
  ): Result<OfferedItems, IllegalTransition> {
    const unmatched = this.#matchableItemsOf(id);
    const unclaimedAdoptions = this.#feedbackAdoptedInto(id);
    const heldKeyByOfferedIndex = new Map<number, ItemKey>();
    const adoptedIndices = new Set<number>();
    for (const [index, offered] of items.entries()) {
      const position = unmatched.findIndex(held => ReviewLedger.#isHeldAs(offered, held));
      const held = position === -1 ? undefined : unmatched.splice(position, 1).at(0);
      if (held !== undefined) {
        heldKeyByOfferedIndex.set(index, held.key);
        continue;
      }
      const adoption = unclaimedAdoptions.findIndex(adopted =>
        ReviewLedger.#isAdoptedAs(offered, adopted),
      );
      if (adoption !== -1) {
        unclaimedAdoptions.splice(adoption, 1);
        adoptedIndices.add(index);
      }
    }
    const missingIndices = items.flatMap((_offered, index) =>
      heldKeyByOfferedIndex.has(index) || adoptedIndices.has(index) ? [] : [index],
    );
    if (missingIndices.length === 0) {
      return { data: { added: [], keys: [...heldKeyByOfferedIndex.values()], ledger: this } };
    }
    const existing = new Set(this.pendingItems.map(({ key }) => key));
    const added = this.addItems(
      id,
      missingIndices.flatMap(index => items.slice(index, index + 1)),
    );
    if (added.error) {
      return { error: added.error };
    }
    const addedKeys = added.data.pendingItems.flatMap(({ key }) =>
      existing.has(key) ? [] : [key],
    );
    const keyByOfferedIndex = new Map([
      ...heldKeyByOfferedIndex,
      ...missingIndices.flatMap((index, position) =>
        addedKeys.slice(position, position + 1).map((key): [number, ItemKey] => [index, key]),
      ),
    ]);
    return {
      data: {
        added: addedKeys,
        keys: [...keyByOfferedIndex]
          .toSorted(([first], [second]) => first - second)
          .map(([, key]) => key),
        ledger: added.data,
      },
    };
  }

  /**
   * Builds the ledger in which each drafted item adopts the viewer's comment in the snapshot that
   * matches it by content and anchor, with nothing else reconciled.
   */
  public adoptingDrafted(snapshot: GithubSnapshot): ReviewLedger {
    return this.#next(
      LedgerReconciler.of({
        now: this.#state.dependencies.now(),
        session: this.#state.dependencies.sessionId,
        snapshot,
      }).adoptDrafted(this.#state.changes),
    );
  }

  public bodyItemKeysOf(githubReviewId: number): Set<ItemKey> {
    return new Set(
      LedgerRecord.of(this.record)
        .bodyOnlyItemsOf(githubReviewId)
        .map(({ key }) => key),
    );
  }

  /**
   * Closes as deleted on GitHub each given item a review carried in its body alone, once an edit of
   * the review's body removed it.
   */
  public bodyItemsRemoved(removal: BodyItemsRemoval): LedgerResult {
    return this.#applied(this.#commands.bodyItemsRemoved(removal));
  }

  public bodyOf(item: ItemKey): null | string {
    if (this.#state.changes.removedBodies.has(item)) {
      return null;
    }
    return (
      this.#state.changes.bodies.get(item) ??
      this.#state.dependencies.store.readBody(this.key, item)
    );
  }

  /**
   * Reads the review body a round stored, or null where the round is unknown or stored none.
   */
  public bodyOfRound(id: RoundId): null | string {
    return this.#textsOf(id)?.reviewBody ?? null;
  }

  public close(pullRequestState: ClosedPullRequestState): LedgerResult {
    return this.#applied(this.#commands.close(pullRequestState));
  }

  public commentDeleted(target: EditedCommentTarget): LedgerResult {
    return this.#applied(this.#commands.commentDeleted(target));
  }

  public defer(items: readonly ItemKey[], followUp: string): LedgerResult {
    return this.#applied(this.#commands.defer(items, followUp));
  }

  /**
   * Lists the moves of items between a previous ledger and this one, leaving out an item that is
   * new in this ledger.
   */
  public deltaFrom(previous: ReviewLedger): LedgerDelta {
    const previousStates = new Map([
      ...previous.record.pending.map(({ key, state }) => [key, state] as const),
      ...previous.record.closed.map(({ closedAs, key }) => [key, closedAs] as const),
    ]);
    return [
      ...this.record.pending.map(({ key, state }) => ({ key, to: state })),
      ...this.record.closed.map(({ closedAs, key }) => ({ key, to: closedAs })),
    ].flatMap(({ key, to }) => {
      const from = previousStates.get(key);
      return from === undefined || from === to ? [] : [{ from, key, to }];
    });
  }

  /**
   * Keeps, from the given item keys, those whose pending item is still a draft, so a held round
   * withholds only drafts.
   */
  public draftedAmong(keys: readonly ItemKey[]): ItemKey[] {
    const wanted = new Set(keys);
    return this.pendingItems.flatMap(({ key, state }): ItemKey[] => {
      if (!wanted.has(key)) {
        return [];
      }
      switch (state) {
        case PendingState.Drafted:
          return [key];
        case PendingState.OnGithubPending:
        case PendingState.Posting:
        case PendingState.Withheld:
          return [];
      }
    });
  }

  public drop(items: readonly ItemKey[], ...request: DropRequest): DropLedgerResult {
    return this.#applied(this.#commands.drop(items, ...request));
  }

  /**
   * Lists the items a GitHub review carries in its body alone that repeat an earlier one's content,
   * each beside the item it repeats.
   *
   * Posting items count as well as posted ones, because GitHub keeps no comment for a finding
   * listed only in the body of a review that is still pending.
   */
  public duplicateItemsOf(githubReviewId: number): DuplicateItem[] {
    return ReviewLedger.#duplicatesAmong(
      LedgerRecord.of(this.record).bodyOnlyItemsOf(githubReviewId),
      (first, second) => first.contentHash === second.contentHash,
    );
  }

  /**
   * Lists the round's pending review findings that repeat an earlier one, each beside the item it
   * repeats.
   */
  public duplicatePendingItemsOf(id: RoundId): DuplicateItem[] {
    return ReviewLedger.#duplicatesAmong(
      this.pendingItems.flatMap(pending => {
        if (pending.round !== id) {
          return [];
        }
        switch (pending.origin) {
          case ItemOrigin.Human:
          case ItemOrigin.Migrated:
            return [];
          case ItemOrigin.Review:
            return [{ item: pending.item, key: pending.key }];
        }
      }),
      (first, second) => FeedbackItem.of(first.item).isSameFindingAs(FeedbackItem.of(second.item)),
    );
  }

  public fixedBeforePost(items: readonly ItemKey[]): LedgerResult {
    return this.#applied(this.#commands.fixedBeforePost(items));
  }

  /**
   * Reports whether a body is the one the given recorded write posted.
   */
  public isPostedBody(options: IsPostedBodyOptions): boolean {
    return this.#postedBodies.isPostedBody(options);
  }

  public isStale(githubUpdatedAt: Timestamp): boolean {
    return (
      this.record.lastReconciled === null ||
      instantOf(this.record.lastReconciled.githubUpdatedAt) < instantOf(githubUpdatedAt)
    );
  }

  /**
   * Lists the keys of the posting items that a GitHub review carries in its body alone, with no
   * comment of their own.
   */
  public itemsCarriedBy(githubReviewId: number): Set<ItemKey> {
    return new Set(
      [...this.#carryingReviewIds].flatMap(([key, reviewId]) =>
        reviewId === githubReviewId ? [key] : [],
      ),
    );
  }

  public joinedPending(pendingJoin: PendingJoin): LedgerResult {
    return this.#applied(this.#commands.joinedPending(pendingJoin));
  }

  public pendingRebuilt(rebuild: PendingRebuild): LedgerResult {
    return this.#applied(this.#commands.pendingRebuilt(rebuild));
  }

  public posted(publication: Publication): LedgerResult {
    return this.#applied(this.#commands.posted(publication));
  }

  /**
   * Finds the recorded write that posted an edited comment's body, which is its posted edit or else
   * the write that created it, or null where none is recorded.
   */
  public postedBodyWriteOf(target: EditedCommentTarget): null | WriteEvent {
    return (
      this.record.writes.find(write => isPostedEditOf(write, target)) ??
      this.record.writes.find(write => isPostedCreationOf(write, target)) ??
      null
    );
  }

  /**
   * Places each posted item among a review's comments on GitHub, by the comment id the ledger holds
   * for it, or else by the one comment that matches what the review sent for it.
   *
   * GitHub's create-review response returns no comment ids, so an item with no held id is placed
   * only where exactly one comment matches what was sent.
   */
  public postedItemsOf({ comments, items, sent }: ItemPlacement): PostedItem[] {
    const heldIds = new Map(
      this.pendingItems.map(item => [item.key, item.githubCommentId] as const),
    );
    return items.map(item => ({
      item,
      location: ReviewLedger.#locationOf(
        ReviewLedger.#placedCommentOf(comments, {
          githubCommentId: heldIds.get(item),
          sent: sent.get(item),
        }),
      ),
    }));
  }

  public posting(
    items: readonly ItemKey[],
    payloadHash: Hash,
    bodyOnlyItems?: readonly ItemKey[],
  ): LedgerResult {
    return this.#applied(this.#commands.posting(items, payloadHash, bodyOnlyItems));
  }

  /**
   * Returns the items of a post that never reached GitHub, or that GitHub refused, to drafts, so
   * they can be posted again.
   *
   * The move is refused where an item is posting under another payload hash, which a later post
   * claimed, so only the refused attempt is unwound.
   */
  public postingFailed(items: readonly ItemKey[], payloadHash: Hash): LedgerResult {
    return this.#applied(this.#commands.postingFailed(items, payloadHash));
  }

  /**
   * Removes the stored ledger once its pull request has stayed closed past the retention period,
   * holding the ledger's lock while it does.
   *
   * The prune is refused where the ledger is read-only, where the ledger still holds pending items,
   * where another writer holds its lock, and where the stored revision is not this ledger's. A
   * read-only ledger is refused before the store is touched, and a ledger whose stored record names
   * a quarantine is retained.
   */
  public prune(): Result<
    PruneOutcome,
    LedgerBusy | LedgerConflict | LedgerHasPendingItems | LedgerReadOnly | LedgerUnreadable
  > {
    const availability = this.#readOnlyAvailability;
    if (availability !== null) {
      return { error: new LedgerReadOnly({ availability, key: this.key }) };
    }
    if (this.record.pending.length > 0) {
      return {
        error: new LedgerHasPendingItems({
          items: this.record.pending.map(({ key }) => key),
          key: this.key,
        }),
      };
    }
    const retirementStart = this.#retirementStart;
    if (
      retirementStart === null ||
      this.#state.dependencies.now().diff(retirementStart).as('days') < LedgerRetentionDays
    ) {
      return { data: PruneOutcome.Retained };
    }
    return ReviewLedger.locked(this.key, this.#state.dependencies, stored =>
      this.#removeStored(stored),
    );
  }

  public publish(id: RoundId, post: Exclude<PostMode, typeof PostMode.None>): LedgerResult {
    return this.#applied(this.#commands.publish(id, post));
  }

  /**
   * Reads the questions a round stored, or null where the round is unknown or stored none.
   */
  public questionsOfRound(id: RoundId): null | string {
    return this.#textsOf(id)?.questions ?? null;
  }

  /**
   * Judges whether the author is ready for another review round: a requested re-review makes the
   * author ready, a ledger with no submitted round leaves the readiness unknown, and otherwise the
   * reply states of the items the ledger records as posted decide it.
   *
   * GitHub keeps no comment, and so no reply state, for a finding listed only in a review's body,
   * so such an item is ready only where a comment answers its row. A posted item that has a comment
   * of its own and no reply state makes the readiness unknown.
   */
  public readiness({ answeredRowIds, isReviewRequested }: ReadinessInput): Readiness {
    if (isReviewRequested) {
      return Readiness.Ready;
    }
    const hasSubmittedRound = this.record.rounds.some(({ history }) =>
      history.some(event => event.kind === HistoryKind.Submitted),
    );
    if (!hasSubmittedRound) {
      return Readiness.Unknown;
    }
    const readinessOfStubs = this.record.closed.flatMap(item => {
      const { postedStub } = LedgerClosedItem.of(item);
      return postedStub === null ? [] : [ReviewLedger.#readinessOfStub(postedStub, answeredRowIds)];
    });
    return readinessOfStubs.reduce<Readiness>(
      (least, readiness) =>
        ReadinessPrecedence[readiness] > ReadinessPrecedence[least] ? readiness : least,
      Readiness.Ready,
    );
  }

  /**
   * Moves each scored item's anchor to the line and path its scoring found at the given head, or
   * marks the anchor outdated where the scoring found none.
   */
  public reAnchored(
    scorings: readonly ReAnchorScoring[],
    options: ReAnchoredOptions,
  ): ReviewLedger {
    return this.#next(this.#commands.reAnchored(scorings, options));
  }

  /**
   * Lists the items whose anchors are re-anchored to the given head: every drafted or withheld
   * item, every item on a pending review and every posting item a review carries in its body alone,
   * in any round, anchored to the new side of the diff at another head and not yet outdated.
   *
   * A left-side anchor points at the base revision, which a diff from one head to the next does not
   * map.
   */
  public reAnchorItemsTo(headSha: Sha): readonly ReAnchorItem[] {
    const carried = this.carriedItemKeys;
    return this.record.pending.flatMap(({ anchor, key, state }) =>
      anchor !== null &&
      anchor.headSha !== headSha &&
      !anchor.outdated &&
      IsReAnchoredOfSide[anchor.side] &&
      (IsReAnchoredOfPendingState[state] || carried.has(key))
        ? [{ headSha: anchor.headSha, key, line: anchor.line, path: anchor.path }]
        : [],
    );
  }

  public reconcile(snapshot: GithubSnapshot): LedgerReconciliation {
    const { changes, findings } = LedgerReconciler.of({
      now: this.#state.dependencies.now(),
      session: this.#state.dependencies.sessionId,
      snapshot,
    }).reconcile(this.#state.changes);
    return {
      findings,
      ledger: this.#next(changes),
      status: findings.length > 0 ? LedgerSyncStatus.Diverged : LedgerSyncStatus.InSync,
    };
  }

  /**
   * Reconciles the ledger with a snapshot of GitHub, saves the result and returns the
   * reconciliation with the saved ledger, refusing where {@link ReviewLedger.save} refuses.
   */
  public reconciledAndSaved(
    snapshot: GithubSnapshot,
  ): Result<
    LedgerReconciliation,
    LedgerConflict | LedgerLockNotHeld | LedgerReadOnly | LedgerUnreadable
  > {
    const reconciliation = this.reconcile(snapshot);
    const saved = reconciliation.ledger.save();
    if (saved.error) {
      return { error: saved.error };
    }
    return { data: { ...reconciliation, ledger: saved.data } };
  }

  /**
   * Records a round's composition, replacing any composition the round recorded before.
   */
  public recordComposition(id: RoundId, composition: CompositionRecord): LedgerResult {
    return this.#applied(this.#commands.recordComposition(id, composition));
  }

  /**
   * Records a round's lead section, replacing any lead section the round recorded before.
   */
  public recordLead(id: RoundId, lead: ReviewLead): ReviewLedger {
    return this.#next(this.#commands.recordLead(id, lead));
  }

  /**
   * Reports whether any round's history records a posting of the payload with the given hash, or
   * the ledger records a write of it in any state.
   */
  public recordsPayload(hash: string): boolean {
    return (
      this.record.rounds
        .flatMap(({ history }) => history)
        .some(event => event.kind === HistoryKind.Posting && event.payloadHash === hash) ||
      this.writeStateOf(hash) !== null
    );
  }

  /**
   * Records a write to GitHub, replacing the write recorded before under the same payload hash.
   *
   * A posted edit of a comment also drops that comment's earlier posted edits under any other
   * payload hash.
   */
  public recordWrite(write: NewWriteEvent): ReviewLedger {
    return this.#next(this.#commands.recordWrite(write));
  }

  /**
   * Records a write as {@link ReviewLedger.recordWrite} does and saves the ledger, refusing
   * where {@link ReviewLedger.save} refuses.
   */
  public recordWriteAndSave(
    write: NewWriteEvent,
  ): Result<ReviewLedger, LedgerConflict | LedgerLockNotHeld | LedgerReadOnly | LedgerUnreadable> {
    return this.recordWrite(write).save();
  }

  public release(items: readonly ItemKey[]): LedgerResult {
    return this.#applied(this.#commands.release(items));
  }

  /**
   * Judges a review's live body against the bodies the ledger records as posted to that review.
   */
  public reviewBodyRecordOf(lookup: ReviewBodyLookup): ReviewBodyRecord {
    return this.#postedBodies.reviewBodyRecordOf(lookup);
  }

  public roundState(id: RoundId): null | RoundState {
    const round = this.record.rounds.find(candidate => candidate.id === id);
    return round === undefined ? null : LedgerRound.of(round).foldedState;
  }

  /**
   * Saves the ledger's changes for its session, refusing where the ledger is read-only, the session
   * does not hold the ledger's lock, the stored revision moved since the ledger was read, or the
   * stored ledger cannot be read.
   *
   * A read-only ledger is refused before the store is touched.
   */
  public save(): Result<
    ReviewLedger,
    LedgerConflict | LedgerLockNotHeld | LedgerReadOnly | LedgerUnreadable
  > {
    const availability = this.#readOnlyAvailability;
    if (availability !== null) {
      return { error: new LedgerReadOnly({ availability, key: this.key }) };
    }
    const { data, error } = this.#state.dependencies.store.save({
      bodies: this.#state.changes.bodies,
      expectedRevision: this.#state.storedRevision,
      key: this.key,
      record: this.record,
      roundTexts: this.#state.roundTexts,
      sessionId: this.#state.dependencies.sessionId,
    });
    if (error) {
      return { error };
    }
    for (const item of this.#state.changes.removedBodies) {
      this.#state.dependencies.store.removeBody(this.key, item);
    }
    return {
      data: ReviewLedger.#storedFrom(data, {
        availability: this.availability,
        dependencies: this.#state.dependencies,
      }),
    };
  }

  public startRound(start: RoundStart): ReviewLedger {
    return this.#next(this.#commands.startRound(start));
  }

  /**
   * Stores a round's review body and questions, replacing any the round stored before, to be
   * written when the ledger saves.
   *
   * The move is refused where the round is unknown or its state no longer admits new items.
   */
  public storeRoundTexts(id: RoundId, texts: RoundTexts): LedgerResult {
    const round = this.record.rounds.find(candidate => candidate.id === id);
    if (
      round === undefined ||
      !RoundMoveSources[RoundMove.AddItems].some(source => source === round.state)
    ) {
      return {
        error: new IllegalTransition({
          from: round === undefined ? null : round.state,
          move: RoundMove.AddItems,
          round: id,
        }),
      };
    }
    const rounds = this.record.rounds.map(candidate =>
      candidate.id === id ? { ...candidate, texts: roundTextFilesOf(id) } : candidate,
    );
    return {
      data: new ReviewLedger({
        ...this.#state,
        changes: {
          ...this.#state.changes,
          record: { ...this.record, revision: this.record.revision + 1, rounds },
        },
        roundTexts: new Map([...this.#state.roundTexts, [id, texts]]),
      }),
    };
  }

  /**
   * Records a review submitted on a round with an event and none of the round's items.
   */
  public submittedWithoutItems(id: RoundId, submission: ItemlessSubmission): LedgerResult {
    return this.#applied(this.#commands.submittedWithoutItems(id, submission));
  }

  public supersede(id: RoundId, supersession: Supersession): LedgerResult {
    return this.#applied(this.#commands.supersede(id, supersession));
  }

  public syncStatus(githubUpdatedAt: Timestamp): LedgerSyncStatus {
    if (this.isStale(githubUpdatedAt)) {
      return LedgerSyncStatus.Stale;
    }
    const latest = this.record.rounds.at(-1);
    const reconciled = latest?.history.findLast(event => event.kind === HistoryKind.Reconciled);
    return reconciled !== undefined && reconciled.findings.length > 0
      ? LedgerSyncStatus.Diverged
      : LedgerSyncStatus.InSync;
  }

  public whyNotOnGitHub(id: RoundId): NotOnGitHubReason | null {
    const round = this.record.rounds.find(candidate => candidate.id === id);
    if (round === undefined || IsOnGitHubOfState[LedgerRound.of(round).foldedState]) {
      return null;
    }
    return (
      NotOnGitHubChecks.map(check => check(round.history)).find(reason => reason !== null) ?? null
    );
  }

  public withhold(items: readonly ItemKey[], reason: WithholdReason): LedgerResult {
    return this.#applied(this.#commands.withhold(items, reason));
  }

  /**
   * Reads the state of the write recorded under the given payload hash, or null where none
   * is recorded.
   */
  public writeStateOf(hash: string): null | WriteState {
    const write = this.record.writes.find(({ payloadHash }) => payloadHash === hash);
    return write === undefined ? null : write.state;
  }
}

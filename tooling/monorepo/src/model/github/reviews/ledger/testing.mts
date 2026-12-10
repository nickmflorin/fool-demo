import { createHash } from 'node:crypto';

import { DateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';

import type {
  Anchor,
  ClosedItem,
  ClosedState,
  GithubComment,
  GithubReview,
  GithubSnapshot,
  Hash,
  HistoryKind,
  ILedgerStore,
  IllegalTransition,
  ItemKey,
  LedgerKey,
  LedgerMove,
  MissingOverrulingName,
  NewLedgerItem,
  PendingState,
  PostedLocation,
  ReplyState,
  ReviewLedgerDependencies,
  ReviewLedgerRecord,
  Round,
  RoundId,
  RoundStart,
  Sha,
  Timestamp,
} from './index.mts';

import { LatestLedgerSchemaVersion } from './constants.mts';
import {
  HashSchema,
  LedgerUnreadable,
  MemoryLedgerStore,
  PostMode,
  ReviewEvent,
  ReviewLedger,
  RoundMode,
  RoundState,
  ShaSchema,
  TimestampSchema,
  WithholdReason,
} from './index.mts';
import { LedgerRecord } from './ledger-record.mts';
import { LedgerRound } from './ledger-round.mts';

/**
 * Defines the pull request every fixture ledger belongs to.
 */
export const Key: LedgerKey = { owner: 'acme', pullRequest: 42, repository: 'larder' };

/**
 * Defines the session every fixture ledger records its events under.
 */
export const SessionId = 'session-a';

/**
 * Defines the moment a fixture harness's clock starts at.
 */
export const StartedAt = DateTime.fromISO('2026-01-01T00:00:00.000Z', { zone: 'utc' });

/**
 * Defines the length of a day in milliseconds, for advancing a fixture clock.
 */
export const DayMs = 24 * 60 * 60 * 1000;

/**
 * Defines the GitHub review id the fixture steps post items to.
 */
export const ReviewId = 500;

/**
 * Defines the bodies of the items a formed fixture ledger holds.
 */
export const DefaultBodies = ['first body', 'second body'] as const;

/**
 * Brands a fixture string as a commit SHA.
 */
export const sha = (text: string): Sha => ShaSchema.parse(text);

/**
 * Brands the sha256 hexadecimal digest of a fixture string as a hash.
 */
export const hashOf = (text: string): Hash =>
  HashSchema.parse(createHash('sha256').update(text).digest('hex'));

/**
 * Hashes a body as {@link hashOf} hashes a fixture string.
 */
export const hashOfBody = (body: string): Hash => hashOf(body);

/**
 * Converts a moment into the timestamp the ledger records.
 */
export const stampOf = (moment: DateTime): Timestamp =>
  TimestampSchema.parse(moment.toUTC().toISO());

/**
 * Defines the pull request head every fixture round reviews.
 */
export const HeadSha = sha('head-1');

/**
 * Defines the patch id of the pull request every fixture round reviews.
 */
export const PatchId = hashOf('patch-1');

/**
 * Defines the payload hash the fixture steps record when an item starts posting.
 */
export const PayloadHash = hashOf('payload-1');

/**
 * Defines the timestamp of the moment a fixture harness's clock starts at.
 */
export const StartedStamp = stampOf(StartedAt);

/**
 * Defines the fields a fixture history event carries at the start of the clock.
 */
export const EventBase = { at: StartedStamp, headSha: HeadSha, session: SessionId } as const;

/**
 * Defines a ledger's dependencies over an in-memory store and a clock a spec advances by hand.
 */
export interface LedgerHarness {
  readonly advanceClock: (milliseconds: number) => void;
  readonly dependencies: ReviewLedgerDependencies;
  readonly store: MemoryLedgerStore;
}

/**
 * Builds a harness whose clock starts at {@link StartedAt} and whose store is empty.
 */
export const harnessOf = (): LedgerHarness => {
  const clock = { now: StartedAt };
  const store = MemoryLedgerStore.empty({
    isProcessAlive: () => true,
    now: () => clock.now,
    processId: 1,
  });
  return {
    advanceClock: milliseconds => {
      clock.now = clock.now.plus({ milliseconds });
    },
    dependencies: { now: () => clock.now, sessionId: SessionId, store },
    store,
  };
};

/**
 * Unwraps a result a spec expects to succeed.
 *
 * @throws {Error} The result's error, where it failed.
 */
export const dataOf = <Value,>(result: Result<Value, Error>): Value => {
  if (result.error !== undefined) {
    throw result.error;
  }
  return result.data;
};

/**
 * Saves a ledger while the harness session holds its lock, and releases the lock afterwards.
 */
export const saveUnderLock = (
  harness: LedgerHarness,
  ledger: ReviewLedger,
): ReturnType<ReviewLedger['save']> => {
  dataOf(harness.store.acquire({ key: ledger.key, sessionId: SessionId }));
  try {
    return ledger.save();
  } finally {
    harness.store.release({ key: ledger.key, sessionId: SessionId });
  }
};

/**
 * Builds the start of a fixture round with the given post mode.
 */
export const roundStartOf = (post: PostMode): RoundStart => ({
  filePatchIds: {},
  mergeBaseSha: sha('base'),
  mode: RoundMode.Peer,
  permission: {
    allowed: true,
    forced: false,
    pinnedHeadSha: HeadSha,
    reason: 'the author is ready',
  },
  post,
  prPatchId: PatchId,
  reviewedHeadSha: HeadSha,
  selection: {
    configHash: hashOf('config'),
    exclude: [],
    include: [],
    loadedRules: { count: 0, listHash: hashOf('rules') },
    presetNames: [],
    resolvedTags: [],
    skippedTags: [],
  },
});

/**
 * Builds an anchor on a line of the fixture file.
 */
export const anchorOf = (line: number): Anchor => ({
  headSha: HeadSha,
  line,
  outdated: false,
  path: 'src/a.ts',
  side: 'RIGHT',
});

/**
 * Builds a new item whose origin is a migration.
 */
export const migratedItemOf = (body: string, anchor: Anchor | null = null): NewLedgerItem => ({
  anchor,
  body,
  source: { origin: 'migrated', severity: 'fix' },
});

/**
 * Builds a new item whose origin is human.
 */
export const humanItemOf = (body: string): NewLedgerItem => ({
  anchor: null,
  body,
  source: { origin: 'human' },
});

/**
 * Names the key of the item at a position in the first round.
 */
export const itemKeyOf = (position: number): ItemKey => `r1-c${position}`;

/**
 * Derives the GitHub comment id the fixture steps give an item.
 */
export const commentIdOf = (key: ItemKey): number =>
  1000 + Number(key.slice(key.indexOf('-c') + 2));

/**
 * Derives the GitHub location the fixture steps post an item to.
 */
export const locationOf = (key: ItemKey): PostedLocation => ({
  commentId: commentIdOf(key),
  threadId: `thread-${key}`,
});

/**
 * Builds the step that starts posting an item.
 */
export const postingStepOf =
  (key: ItemKey): LedgerMove =>
  ledger =>
    ledger.posting([key], PayloadHash);

/**
 * Builds the step that joins an item to the fixture's pending review.
 */
export const joinStepOf =
  (key: ItemKey): LedgerMove =>
  ledger =>
    ledger.joinedPending({
      comments: [{ githubCommentId: commentIdOf(key), item: key }],
      githubReviewId: ReviewId,
    });

/**
 * Builds the step that records an item as posted in a submitted review.
 */
export const postedStepOf =
  (key: ItemKey): LedgerMove =>
  ledger =>
    ledger.posted({
      event: ReviewEvent.Comment,
      githubReviewId: ReviewId,
      items: [{ item: key, location: locationOf(key) }],
      route: 'review',
    });

/**
 * Defines a state a fixture can bring an item to, pending or closed.
 */
export type ItemFixtureState =
  | 'deferred-to-follow-up'
  | 'drafted'
  | 'dropped'
  | 'fixed-before-post'
  | 'on-github-pending'
  | 'posted'
  | 'posting'
  | 'withheld';

const StepsToReach = {
  'deferred-to-follow-up': key => [ledger => ledger.defer([key], 'https://example.test/follow-up')],
  drafted: () => [],
  dropped: key => [ledger => ledger.drop([key], 'declined')],
  'fixed-before-post': key => [ledger => ledger.fixedBeforePost([key])],
  'on-github-pending': key => [postingStepOf(key), joinStepOf(key)],
  posted: key => [postingStepOf(key), postedStepOf(key)],
  posting: key => [postingStepOf(key)],
  withheld: key => [ledger => ledger.withhold([key], WithholdReason.NotReady)],
} as const satisfies Record<ItemFixtureState, (key: ItemKey) => readonly LedgerMove[]>;

/**
 * Builds a ledger with one started round holding the default items as drafts.
 */
export const formedLedgerOf = (
  harness: LedgerHarness,
  post: PostMode = PostMode.Pending,
): ReviewLedger =>
  dataOf(
    ledgerAfter(ReviewLedger.empty(Key, harness.dependencies).startRound(roundStartOf(post)), [
      ledger =>
        ledger.addItems(
          'r1',
          DefaultBodies.map(body => migratedItemOf(body)),
        ),
    ]),
  );

/**
 * Builds a ledger with one round holding an item in each of the given states, in order.
 */
export const ledgerWithItems = (
  harness: LedgerHarness,
  states: readonly ItemFixtureState[],
  makeItem: (body: string) => NewLedgerItem = body => migratedItemOf(body),
): ReviewLedger =>
  dataOf(
    ledgerAfter(
      ReviewLedger.empty(Key, harness.dependencies).startRound(roundStartOf(PostMode.Pending)),
      [
        ledger =>
          ledger.addItems(
            'r1',
            states.map((_state, index) => makeItem(`body ${index + 1}`)),
          ),
        ...states.flatMap((state, index) => StepsToReach[state](itemKeyOf(index + 1))),
      ],
    ),
  );

/**
 * Applies each move to a ledger in order, stopping at the first one that fails.
 */
export const ledgerAfter = (
  ledger: ReviewLedger,
  moves: readonly LedgerMove[],
): Result<ReviewLedger, IllegalTransition | MissingOverrulingName> =>
  moves.reduce<Result<ReviewLedger, IllegalTransition | MissingOverrulingName>>(
    (current, move) => (current.error === undefined ? move(current.data) : current),
    { data: ledger },
  );

/**
 * Finds a round in a ledger's record.
 */
export const ledgerRoundOf = (ledger: ReviewLedger, id: RoundId): Round =>
  LedgerRecord.of(ledger.record).roundOf(id);

/**
 * Lists the kinds of the history events a ledger's round holds.
 */
export const ledgerHistoryKindsOf = (ledger: ReviewLedger, id: RoundId): readonly HistoryKind[] =>
  LedgerRound.of(ledgerRoundOf(ledger, id)).historyKinds;

/**
 * Finds the state of a pending item or the way a closed item closed, or null where the ledger holds
 * no such item.
 */
export const ledgerItemStateOf = (
  ledger: ReviewLedger,
  key: ItemKey,
): ClosedState | null | PendingState =>
  ledger.record.pending.find(item => item.key === key)?.state ??
  ledger.record.closed.find(item => item.key === key)?.closedAs ??
  null;

/**
 * Builds a forming first round, with the given fields overridden.
 */
export const roundOf = (overrides: Partial<Round>): Round => ({
  ...roundStartOf(PostMode.Pending),
  composition: null,
  event: null,
  githubReviewId: null,
  history: [],
  id: 'r1',
  state: RoundState.Forming,
  texts: null,
  ...overrides,
});

/**
 * Builds an empty ledger record for the fixture pull request, with the given fields overridden.
 */
export const recordOf = (overrides: Partial<ReviewLedgerRecord>): ReviewLedgerRecord => ({
  closed: [],
  closedAt: null,
  lastReconciled: null,
  owner: Key.owner,
  pending: [],
  pullRequest: Key.pullRequest,
  quarantinedPath: null,
  repository: Key.repository,
  revision: 0,
  rounds: [],
  schemaVersion: LatestLedgerSchemaVersion,
  writes: [],
  ...overrides,
});

/**
 * Builds a ledger over a fixture record, as though it were read from the store.
 */
export const ledgerOfRecord = (
  harness: LedgerHarness,
  overrides: Partial<ReviewLedgerRecord>,
): ReviewLedger => ReviewLedger.of(recordOf(overrides), harness.dependencies);

/**
 * Builds a posted item whose origin is human, at the fixture's location for its key.
 */
export const postedStubOf = (
  key: ItemKey,
  replyState: null | ReplyState,
  round: RoundId = 'r1',
  location: null | ReturnType<typeof locationOf> = locationOf(key),
): ClosedItem => ({
  closedAs: 'posted',
  closedAt: StartedStamp,
  contentHash: hashOf('stub'),
  githubReviewId: ReviewId,
  key,
  location,
  origin: 'human',
  replyState,
  round,
});

/**
 * Builds an open, unanchored GitHub comment, with the given fields overridden.
 */
export const commentOf = (
  id: number,
  body: string,
  overrides: Partial<GithubComment> = {},
): GithubComment => ({
  anchor: null,
  body,
  id,
  isReply: false,
  replyState: { state: 'open' },
  threadId: `thread-${id}`,
  ...overrides,
});

/**
 * Builds a pending GitHub review holding the given comments.
 */
export const pendingReviewOf = (id: number, comments: readonly GithubComment[]): GithubReview => ({
  comments,
  id,
  state: 'pending',
});

/**
 * Builds a submitted GitHub review holding the given comments.
 */
export const submittedReviewOf = (
  id: number,
  comments: readonly GithubComment[],
  event: ReviewEvent = ReviewEvent.Comment,
): GithubReview => ({ comments, event, id, state: 'submitted' });

/**
 * Builds a GitHub snapshot of the fixture pull request with no reviews, with the given fields
 * overridden.
 */
export const snapshotOf = (overrides: Partial<GithubSnapshot> = {}): GithubSnapshot => ({
  headSha: HeadSha,
  isComplete: false,
  patchId: PatchId,
  reviews: [],
  updatedAt: stampOf(StartedAt.plus({ hours: 1 })),
  ...overrides,
});

/**
 * Builds a store whose ledger for the key is always unreadable, through a load as through a read,
 * and whose repository listing always names that key.
 */
export const unreadableStoreOf = (key: LedgerKey): ILedgerStore => ({
  acquire: ({ sessionId }) => ({
    data: { acquiredAt: StartedStamp, processId: 1, sessionId },
  }),
  keys: () => [key],
  load: () => ({ error: new LedgerUnreadable({ key, reason: 'the file cannot be read.' }) }),
  read: () => ({ error: new LedgerUnreadable({ key, reason: 'the file is not JSON.' }) }),
  readBody: () => null,
  readRoundTexts: () => null,
  release: () => undefined,
  remove: () => undefined,
  removeBody: () => undefined,
  save: () => ({ error: new LedgerUnreadable({ key, reason: 'the file is not JSON.' }) }),
});

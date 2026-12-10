import { z } from 'zod';

import type { FormatOnlyClass } from '../../../../config/pull-requests/review-write-denials.mts';
import type { CompositionRecord } from '../types.mts';
import type {
  AddressedSubstate,
  Anchor,
  ClosedItem,
  ClosedItemFields,
  ClosedOrigin,
  ClosedStatus,
  ItemKey,
  PendingItem,
  PendingItemFields,
  PendingOrigin,
  PendingStatus,
  PostedLocation,
  Reconciliation,
  ReplyState,
  ReviewLedgerRecord,
  Round,
  RoundId,
  RoundPermission,
  SelectionProvenance,
  WriteEvent,
} from './types/index.mts';

import { CompositionPart, PartStatus } from '../../../../config/pull-requests/composition.mts';
import {
  LegacyParty,
  LegacyPartyAffects,
} from '../../../../config/pull-requests/feedback/rating.mts';
import { ReviewWriteClass } from '../../../../config/pull-requests/review-write-classes.mts';
import { FormatOnlySubcommands } from '../../../../config/pull-requests/review-write-denials.mts';
import { FeedbackSeveritySchema, ReviewLeadSchema } from '../feedback/model.mts';
import { FeedbackItemSchema } from '../feedback/schemas.mts';
import { WriteTargetSchema } from '../schemas.mts';

import { withAnchorHeads } from './anchor-heads.mts';
import { LatestLedgerSchemaVersion } from './constants.mts';
import {
  AddressedKind,
  ClosedState,
  DiffSide,
  DropReason,
  HistoryKind,
  ItemOrigin,
  PendingState,
  PostMode,
  PullRequestState,
  ReconciliationSignal,
  ReplyStateKind,
  ResolvedFrom,
  ReviewEvent,
  RoundMode,
  RoundState,
  UnnamedDropReason,
  WithholdReason,
  WriteState,
} from './enums.mts';

const LowercaseHex = /^[0-9a-f]+$/;

/**
 * Defines a git commit SHA as the ledger file stores it.
 */
export const ShaSchema = z.string().min(1).brand<'Sha'>();

/**
 * Defines a hash the ledger file stores, such as a patch id or the hash of an item's content, as
 * lowercase hexadecimal of any length.
 */
export const HashSchema = z.string().regex(LowercaseHex).brand<'Hash'>();

/**
 * Defines a moment in time as the ledger file stores it.
 */
export const TimestampSchema = z.string().datetime({ offset: true }).brand<'Timestamp'>();

const RoundIdPattern = /^r\d+$/;

const ItemKeyPattern = /^r\d+-c\d+$/;

const matching = (pattern: RegExp) => (value: unknown) =>
  typeof value === 'string' && pattern.test(value);

/**
 * Defines a {@link RoundId} as the ledger file stores it.
 */
export const RoundIdSchema = z.custom<RoundId>(matching(RoundIdPattern));

/**
 * Defines an {@link ItemKey} as the ledger file stores it.
 */
export const ItemKeySchema = z.custom<ItemKey>(matching(ItemKeyPattern));

/**
 * Defines one discrepancy that reconciling a ledger against GitHub found, as the ledger file stores
 * it.
 */
export const ReconciliationFindingSchema = z.object({
  items: z.array(ItemKeySchema).readonly(),
  round: RoundIdSchema.nullable(),
  signal: z.nativeEnum(ReconciliationSignal),
});

type SchemaOf<Value> = z.ZodType<Value, z.ZodTypeDef, unknown>;

const PartStatusSchema = z.nativeEnum(PartStatus);

/**
 * Defines a round's composition as the ledger file stores it.
 *
 * Ledger files written at schema versions 2 and 3 store the defects part as `parts.correctness` and
 * its source as `correctnessSource`.
 */
const CompositionRecordSchema: SchemaOf<CompositionRecord> = z
  .object({
    correctnessSource: z.string().nullable().optional(),
    defectsSource: z.string().nullable().optional(),
    parts: z
      .object({
        [CompositionPart.Defects]: PartStatusSchema.optional(),
        [CompositionPart.Lenses]: PartStatusSchema,
        [CompositionPart.Rules]: PartStatusSchema,
        correctness: PartStatusSchema.optional(),
      })
      .readonly(),
    unansweredQuestions: z.number().int().nonnegative(),
  })
  .transform(({ correctnessSource, defectsSource, parts, unansweredQuestions }, context) => {
    const defects = parts[CompositionPart.Defects] ?? parts.correctness;
    const source = defectsSource === undefined ? correctnessSource : defectsSource;
    if (defects === undefined || source === undefined) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: 'A composition names its defects' });
      return z.NEVER;
    }
    return {
      defectsSource: source,
      parts: {
        [CompositionPart.Defects]: defects,
        [CompositionPart.Lenses]: parts[CompositionPart.Lenses],
        [CompositionPart.Rules]: parts[CompositionPart.Rules],
      },
      unansweredQuestions,
    };
  });

const HistoryBaseShape = {
  at: TimestampSchema,
  headSha: ShaSchema,
  session: z.string().min(1),
};

const ItemKeysSchema = z.array(ItemKeySchema).readonly();

/**
 * Defines a {@link HistoryEvent} as the ledger file stores it.
 */
export const HistoryEventUnion = z.discriminatedUnion('kind', [
  z.object({
    ...HistoryBaseShape,
    kind: z.literal(HistoryKind.RoundStarted),
    mode: z.nativeEnum(RoundMode),
    post: z.nativeEnum(PostMode),
  }),
  z.object({
    ...HistoryBaseShape,
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.ItemsAdded),
  }),
  z.object({
    ...HistoryBaseShape,
    composition: CompositionRecordSchema,
    kind: z.literal(HistoryKind.CompositionRecorded),
  }),
  z.object({
    ...HistoryBaseShape,
    from: RoundIdSchema,
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.ItemsFoldedIn),
  }),
  z.object({
    ...HistoryBaseShape,
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.Withheld),
    reason: z.nativeEnum(WithholdReason),
  }),
  z.object({
    ...HistoryBaseShape,
    bodyOnlyItems: ItemKeysSchema.optional(),
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.Posting),
    payloadHash: HashSchema,
  }),
  z.object({
    ...HistoryBaseShape,
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.PostingFailed),
    payloadHash: HashSchema,
  }),
  z.object({
    ...HistoryBaseShape,
    githubReviewId: z.number().int(),
    kind: z.literal(HistoryKind.PendingCreated),
  }),
  z.object({
    ...HistoryBaseShape,
    githubReviewId: z.number().int(),
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.PendingRebuilt),
  }),
  z.object({
    ...HistoryBaseShape,
    event: z.nativeEnum(ReviewEvent),
    githubReviewId: z.number().int(),
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.Submitted),
  }),
  z.object({ ...HistoryBaseShape, items: ItemKeysSchema, kind: z.literal(HistoryKind.Replied) }),
  z.object({
    ...HistoryBaseShape,
    githubReviewId: z.number().int(),
    items: ItemKeysSchema,
    kind: z.literal(HistoryKind.AdoptedFromOutsideReview),
  }),
  z.object({
    ...HistoryBaseShape,
    kind: z.literal(HistoryKind.Published),
    post: z.nativeEnum(PostMode),
  }),
  z.object({
    ...HistoryBaseShape,
    findings: z.array(ReconciliationFindingSchema).readonly(),
    kind: z.literal(HistoryKind.Reconciled),
  }),
  z.object({
    ...HistoryBaseShape,
    kind: z.literal(HistoryKind.Rebased),
    newHeadSha: ShaSchema,
    newPatchId: HashSchema,
  }),
  z.object({
    ...HistoryBaseShape,
    kind: z.literal(HistoryKind.HeadMoved),
    previousHeadSha: ShaSchema,
  }),
  z.object({
    ...HistoryBaseShape,
    kind: z.literal(HistoryKind.Superseded),
    laterRound: RoundIdSchema,
  }),
  z.object({
    ...HistoryBaseShape,
    kind: z.literal(HistoryKind.Migrated),
    sourceSchemaVersion: z.number().int().positive(),
  }),
  z.object({
    ...HistoryBaseShape,
    kind: z.literal(HistoryKind.Closed),
    pullRequestState: z.enum([PullRequestState.Closed, PullRequestState.Merged]),
  }),
]);

const AbsentSchema = z.never().optional();

/**
 * Defines a {@link Reconciliation} as the ledger file stores it.
 */
export const ReconciliationSchema: SchemaOf<Reconciliation> = z.object({
  at: TimestampSchema,
  githubUpdatedAt: TimestampSchema,
  headSha: ShaSchema,
});

/**
 * Defines a {@link RoundPermission} as the ledger file stores it.
 */
export const RoundPermissionSchema: SchemaOf<RoundPermission> = z.object({
  allowed: z.boolean(),
  forced: z.boolean(),
  pinnedHeadSha: ShaSchema,
  reason: z.string(),
});

/**
 * Defines a {@link SelectionProvenance} as the ledger file stores it.
 */
export const SelectionProvenanceSchema: SchemaOf<SelectionProvenance> = z.object({
  configHash: HashSchema,
  exclude: z.array(z.string()).readonly(),
  include: z.array(z.string()).readonly(),
  loadedRules: z.object({ count: z.number().int().nonnegative(), listHash: HashSchema }),
  presetNames: z.array(z.string()).readonly(),
  resolvedTags: z.array(z.string()).readonly(),
  skippedTags: z.array(z.string()).readonly(),
});

/**
 * Defines a {@link Round} as the ledger file stores it.
 *
 * A stored version-two round may lack a composition, and a round stored before version four lacks
 * its texts, so either one missing reads as null rather than failing the parse.
 */
export const RoundSchema: SchemaOf<Round> = z.object({
  composition: CompositionRecordSchema.nullable().default(null),
  event: z.nativeEnum(ReviewEvent).nullable(),
  filePatchIds: z.record(z.string(), HashSchema),
  githubReviewId: z.number().int().nullable(),
  history: z.array(HistoryEventUnion).readonly(),
  id: RoundIdSchema,
  lead: ReviewLeadSchema.optional(),
  mergeBaseSha: ShaSchema,
  mode: z.nativeEnum(RoundMode),
  permission: RoundPermissionSchema,
  post: z.nativeEnum(PostMode),
  prPatchId: HashSchema,
  reviewedHeadSha: ShaSchema,
  selection: SelectionProvenanceSchema,
  state: z.nativeEnum(RoundState),
  texts: z
    .object({ questionsFile: z.string().min(1), reviewBodyFile: z.string().min(1) })
    .nullable()
    .default(null),
});

/**
 * Defines an {@link Anchor} as the ledger file stores it.
 */
export const AnchorSchema: SchemaOf<Anchor> = z.object({
  headSha: ShaSchema,
  line: z.number().int().positive(),
  outdated: z.boolean(),
  path: z.string().min(1),
  side: z.enum([DiffSide.Left, DiffSide.Right]),
});

/**
 * Defines a {@link PostedLocation} as the ledger file stores it.
 */
export const PostedLocationSchema: SchemaOf<PostedLocation> = z.object({
  commentId: z.number().int(),
  threadId: z.string().min(1),
});

const PendingItemFieldsSchema: SchemaOf<PendingItemFields> = z.object({
  anchor: AnchorSchema.nullable(),
  bodyFile: z.string().min(1),
  contentHash: HashSchema,
  key: ItemKeySchema,
  round: RoundIdSchema,
});

const withRating = (stored: unknown): unknown => {
  if (
    typeof stored !== 'object' ||
    stored === null ||
    'rating' in stored ||
    !('impact' in stored || 'likelihood' in stored)
  ) {
    return stored;
  }
  const isRatingKey = (key: string): boolean => key === 'impact' || key === 'likelihood';
  return {
    ...Object.fromEntries(Object.entries(stored).filter(([key]) => !isRatingKey(key))),
    rating: Object.fromEntries(Object.entries(stored).filter(([key]) => isRatingKey(key))),
  };
};

const withLegacyAffects = (stored: unknown): unknown => {
  if (
    typeof stored !== 'object' ||
    stored === null ||
    'affects' in stored ||
    !('party' in stored)
  ) {
    return stored;
  }
  const party = Object.values(LegacyParty).find(legacyParty => legacyParty === stored.party);
  return party === undefined
    ? stored
    : {
        ...Object.fromEntries(Object.entries(stored).filter(([key]) => key !== 'party')),
        affects: [LegacyPartyAffects[party]],
      };
};

const withAffects = (stored: unknown): unknown => withRating(withLegacyAffects(stored));

const PendingOriginSchema: SchemaOf<PendingOrigin> = z.discriminatedUnion('origin', [
  z.object({
    item: z.preprocess(withAffects, FeedbackItemSchema),
    origin: z.literal(ItemOrigin.Review),
    severity: AbsentSchema,
  }),
  z.object({ item: AbsentSchema, origin: z.literal(ItemOrigin.Human), severity: AbsentSchema }),
  z.object({
    item: AbsentSchema,
    origin: z.literal(ItemOrigin.Migrated),
    severity: FeedbackSeveritySchema,
  }),
]);

const PendingStatusSchema: SchemaOf<PendingStatus> = z.discriminatedUnion('state', [
  z.object({
    githubCommentId: AbsentSchema,
    isAdoptedFromOutside: AbsentSchema,
    payloadHash: AbsentSchema,
    reason: AbsentSchema,
    state: z.literal(PendingState.Drafted),
  }),
  z.object({
    githubCommentId: AbsentSchema,
    isAdoptedFromOutside: AbsentSchema,
    payloadHash: HashSchema,
    reason: AbsentSchema,
    state: z.literal(PendingState.Posting),
  }),
  z.object({
    githubCommentId: z.number().int(),
    isAdoptedFromOutside: z.literal(true).optional(),
    payloadHash: AbsentSchema,
    reason: AbsentSchema,
    state: z.literal(PendingState.OnGithubPending),
  }),
  z.object({
    githubCommentId: AbsentSchema,
    isAdoptedFromOutside: AbsentSchema,
    payloadHash: AbsentSchema,
    reason: z.nativeEnum(WithholdReason),
    state: z.literal(PendingState.Withheld),
  }),
]);

/**
 * Defines a {@link PendingItem} as the ledger file stores it.
 */
export const PendingItemSchema: SchemaOf<PendingItem> = z.intersection(
  PendingItemFieldsSchema,
  z.intersection(PendingOriginSchema, PendingStatusSchema),
);

const AddressedSubstateSchema: SchemaOf<AddressedSubstate> = z.discriminatedUnion('kind', [
  z.object({
    commit: AbsentSchema,
    kind: z.literal(AddressedKind.Declined),
    link: AbsentSchema,
    reasoning: z.string().min(1),
  }),
  z.object({
    commit: AbsentSchema,
    kind: z.literal(AddressedKind.Deferred),
    link: z.string().min(1),
    reasoning: AbsentSchema,
  }),
  z.object({
    commit: ShaSchema,
    kind: z.literal(AddressedKind.Fixed),
    link: AbsentSchema,
    reasoning: AbsentSchema,
  }),
]);

/**
 * Defines a {@link ReplyState} as the ledger file stores it.
 */
export const ReplyStateSchema: SchemaOf<ReplyState> = z.discriminatedUnion('state', [
  z.object({
    from: AbsentSchema,
    state: z.literal(ReplyStateKind.Open),
    substate: AbsentSchema,
  }),
  z.object({
    from: AbsentSchema,
    state: z.literal(ReplyStateKind.Addressed),
    substate: AddressedSubstateSchema,
  }),
  z.object({
    from: z.enum([
      ResolvedFrom.Declined,
      ResolvedFrom.Deferred,
      ResolvedFrom.Fixed,
      ResolvedFrom.Withdrawn,
    ]),
    state: z.literal(ReplyStateKind.Resolved),
    substate: AbsentSchema,
  }),
]);

const ClosedItemFieldsSchema: SchemaOf<ClosedItemFields> = z.object({
  closedAt: TimestampSchema,
  contentHash: HashSchema,
  key: ItemKeySchema,
  round: RoundIdSchema,
});

const ClosedOriginSchema: SchemaOf<ClosedOrigin> = z.union([
  z.object({
    classification: z.string(),
    origin: z.literal(ItemOrigin.Review),
    severity: FeedbackSeveritySchema,
  }),
  z.object({
    classification: AbsentSchema,
    origin: z.literal(ItemOrigin.Review),
    severity: AbsentSchema,
  }),
  z.object({
    classification: AbsentSchema,
    origin: z.literal(ItemOrigin.Human),
    severity: AbsentSchema,
  }),
  z.object({
    classification: AbsentSchema,
    origin: z.literal(ItemOrigin.Migrated),
    severity: FeedbackSeveritySchema,
  }),
]);

const ClosedStatusSchema: SchemaOf<ClosedStatus> = z.union([
  z.object({
    closedAs: z.literal(ClosedState.Posted),
    followUp: AbsentSchema,
    githubReviewId: z.number().int(),
    item: z.preprocess(withAffects, FeedbackItemSchema).optional(),
    location: PostedLocationSchema.nullable(),
    overruledBy: AbsentSchema,
    reason: AbsentSchema,
    replyState: ReplyStateSchema.nullable(),
  }),
  z.object({
    closedAs: z.literal(ClosedState.Dropped),
    followUp: AbsentSchema,
    githubReviewId: AbsentSchema,
    item: AbsentSchema,
    location: AbsentSchema,
    overruledBy: z.string().trim().min(1),
    reason: z.literal(DropReason.Overruled),
    replyState: AbsentSchema,
  }),
  z.object({
    closedAs: z.literal(ClosedState.Dropped),
    followUp: AbsentSchema,
    githubReviewId: AbsentSchema,
    item: AbsentSchema,
    location: AbsentSchema,
    overruledBy: AbsentSchema,
    reason: z.nativeEnum(UnnamedDropReason),
    replyState: AbsentSchema,
  }),
  z.object({
    closedAs: z.literal(ClosedState.FixedBeforePost),
    followUp: AbsentSchema,
    githubReviewId: AbsentSchema,
    item: AbsentSchema,
    location: AbsentSchema,
    overruledBy: AbsentSchema,
    reason: AbsentSchema,
    replyState: AbsentSchema,
  }),
  z.object({
    closedAs: z.literal(ClosedState.DeferredToFollowUp),
    followUp: z.string().min(1),
    githubReviewId: AbsentSchema,
    item: AbsentSchema,
    location: AbsentSchema,
    overruledBy: AbsentSchema,
    reason: AbsentSchema,
    replyState: AbsentSchema,
  }),
]);

/**
 * Defines a {@link ClosedItem} as the ledger file stores it.
 */
export const ClosedItemSchema: SchemaOf<ClosedItem> = z.intersection(
  ClosedItemFieldsSchema,
  z.intersection(ClosedOriginSchema, ClosedStatusSchema),
);

const FormatOnlyClassSchema = z
  .nativeEnum(ReviewWriteClass)
  .refine((writeClass): writeClass is FormatOnlyClass => writeClass in FormatOnlySubcommands);

const NonPostedWriteStateSchema = z.union([
  z.literal(WriteState.Failed),
  z.literal(WriteState.Posting),
  z.literal(WriteState.Unknown),
]);

const WriteEventShape = {
  at: TimestampSchema,
  payloadHash: HashSchema,
  session: z.string().min(1),
  target: WriteTargetSchema,
  writeClass: z.union([FormatOnlyClassSchema, z.literal(ReviewWriteClass.Review)]),
};

const WriteEventSchema: SchemaOf<WriteEvent> = z.union([
  z.object({
    ...WriteEventShape,
    githubCommentId: z.number().int(),
    state: z.literal(WriteState.Posted),
  }),
  z.object({
    ...WriteEventShape,
    githubCommentId: z.number().int().nullable(),
    state: NonPostedWriteStateSchema,
  }),
]);

const StoredEventSchema = z
  .object({ items: z.array(z.string()).optional(), kind: z.string() })
  .passthrough();

const StoredRoundSchema = z
  .object({ history: z.array(StoredEventSchema), id: z.string(), reviewedHeadSha: z.string() })
  .passthrough();

const StoredItemSchema = z
  .object({
    anchor: z.object({ headSha: z.unknown(), outdated: z.unknown() }).passthrough().nullable(),
    key: z.string(),
    origin: z.string(),
    round: z.string(),
  })
  .passthrough();

const StoredAnchorHeadsSchema = z
  .object({
    pending: z.array(StoredItemSchema),
    rounds: z.array(StoredRoundSchema),
    schemaVersion: z.number().lt(LatestLedgerSchemaVersion),
  })
  .passthrough();

/**
 * Describes one history event of a round, as a ledger stored below the current schema version
 * holds it.
 */
export type StoredEvent = z.infer<typeof StoredEventSchema>;

/**
 * Describes a round as a ledger stored below the current schema version holds it.
 */
export type StoredRound = z.infer<typeof StoredRoundSchema>;

/**
 * Describes a pending item as a ledger stored below the current schema version holds it.
 */
export type StoredItem = z.infer<typeof StoredItemSchema>;

/**
 * Describes the parts of a ledger stored below the current schema version that finding its
 * anchors' commits reads.
 */
export type StoredAnchorHeads = z.infer<typeof StoredAnchorHeadsSchema>;

const withStoredAnchorHeads = (stored: unknown): unknown => {
  const parsed = StoredAnchorHeadsSchema.safeParse(stored);
  return parsed.success ? withAnchorHeads(parsed.data) : stored;
};

/**
 * Defines a {@link ReviewLedgerRecord} as its file stores it.
 *
 * The store holds ledgers that earlier versions of this tooling wrote, so a stored ledger may lack
 * the list of one-off writes, the moment its pull request closed or the path of its quarantine, and
 * a pending item's anchor may lack the commit it was taken at.
 */
export const ReviewLedgerRecordSchema: SchemaOf<ReviewLedgerRecord> = z.preprocess(
  withStoredAnchorHeads,
  z.object({
    closed: z.array(ClosedItemSchema).readonly(),
    closedAt: TimestampSchema.nullable().default(null),
    lastReconciled: ReconciliationSchema.nullable(),
    owner: z.string().min(1),
    pending: z.array(PendingItemSchema).readonly(),
    pullRequest: z.number().int().positive(),
    quarantinedPath: z.string().min(1).nullable().default(null),
    repository: z.string().min(1),
    revision: z.number().int().nonnegative(),
    rounds: z.array(RoundSchema).readonly(),
    schemaVersion: z
      .union([
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal(6),
        z.literal(LatestLedgerSchemaVersion),
      ])
      .transform((): typeof LatestLedgerSchemaVersion => LatestLedgerSchemaVersion),
    writes: z.array(WriteEventSchema).readonly().default([]),
  }),
);

/**
 * Defines the schema version of a stored ledger, as its file stores it, ignoring every other field.
 *
 * A file written by a newer schema version is recognized by its version alone, because the rest of
 * it may not parse under this schema.
 */
export const StoredSchemaVersionSchema = z.object({ schemaVersion: z.number() });

export const LedgerLockSchema = z.object({
  acquiredAt: z.string().datetime({ offset: true }),
  processId: z.number().int().nonnegative(),
  sessionId: z.string().min(1),
});

import type { FeedbackSeverity } from '../../../../../config/pull-requests/feedback/rating.mts';
import type { ReviewWriteClass } from '../../../../../config/pull-requests/review-write-classes.mts';
import type { FormatOnlyClass } from '../../../../../config/pull-requests/review-write-denials.mts';
import type { ReviewLead } from '../../feedback/model.mts';
import type { FeedbackItemRecord } from '../../feedback/types.mts';
import type { CompositionRecord, WriteTarget } from '../../types.mts';
import type { LatestLedgerSchemaVersion } from '../constants.mts';
import type {
  AddressedKind,
  ClosedState,
  DiffSide,
  DropReason,
  HistoryKind,
  ItemOrigin,
  PendingState,
  PostMode,
  ReplyStateKind,
  ResolvedFrom,
  ReviewEvent,
  RoundMode,
  RoundState,
  UnnamedDropReason,
  WithholdReason,
  WriteState,
} from '../enums.mts';
import type {
  HashSchema,
  HistoryEventUnion,
  ReconciliationFindingSchema,
  ShaSchema,
  TimestampSchema,
} from '../schemas.mts';
import type { z } from 'zod';

export type Sha = z.infer<typeof ShaSchema>;

export type Hash = z.infer<typeof HashSchema>;

export type Timestamp = z.infer<typeof TimestampSchema>;

/**
 * Defines the identifier of a review round in a pull request's ledger.
 */
export type RoundId = `r${number}`;

/**
 * Defines the key that identifies one review item in a pull request's ledger.
 */
export type ItemKey = `${RoundId}-c${number}`;

/**
 * Defines the classification a review gave one of its findings.
 */
export type Classification = string;

/**
 * Defines the severity of a ledger item, on the scale {@link FeedbackSeverity} sets.
 */
export type Severity = FeedbackSeverity;

export type ReconciliationFinding = z.infer<typeof ReconciliationFindingSchema>;

type HistoryMember = z.infer<typeof HistoryEventUnion>;

type KeyOfAnyMember<Member> = Member extends unknown ? keyof Member : never;

type Exclusive<Member, Keys extends PropertyKey> = Member extends unknown
  ? Readonly<Member> & Readonly<Partial<Record<Exclude<Keys, keyof Member>, never>>>
  : never;

/**
 * Defines an event in a round's history, as the ledger file stores it.
 */
export type HistoryEvent = Exclusive<HistoryMember, KeyOfAnyMember<HistoryMember>>;

/**
 * Defines the state a pull request was in when a round's history recorded it closing.
 */
export type ClosedPullRequestState = Extract<
  HistoryEvent,
  { readonly kind: typeof HistoryKind.Closed }
>['pullRequestState'];

/**
 * Defines the last reconciliation of a ledger against GitHub.
 */
export interface Reconciliation {
  readonly at: Timestamp;
  readonly githubUpdatedAt: Timestamp;
  readonly headSha: Sha;
}

/**
 * Defines the decision on whether a round could start, as the round records it.
 */
export interface RoundPermission {
  readonly allowed: boolean;
  readonly forced: boolean;
  readonly pinnedHeadSha: Sha;
  readonly reason: string;
}

/**
 * Defines how the rules a round reviewed against were selected.
 */
export interface SelectionProvenance {
  readonly configHash: Hash;
  readonly exclude: readonly string[];
  readonly include: readonly string[];
  readonly loadedRules: { readonly count: number; readonly listHash: Hash };
  readonly presetNames: readonly string[];
  readonly resolvedTags: readonly string[];
  readonly skippedTags: readonly string[];
}

/**
 * Defines the files, relative to a ledger's folder, that hold a round's review body and questions.
 *
 * GitHub drops a pending review's body when the review is created, so the stored file is the only
 * copy of the body a round composed.
 */
export interface RoundTextFiles {
  readonly questionsFile: string;
  readonly reviewBodyFile: string;
}

/**
 * Defines one review round in a pull request's ledger.
 */
export interface Round {
  /**
   * The composition the round recorded, or null where it recorded none.
   */
  readonly composition: CompositionRecord | null;
  readonly event: null | ReviewEvent;
  readonly filePatchIds: Readonly<Partial<Record<string, Hash>>>;
  readonly githubReviewId: null | number;
  readonly history: readonly HistoryEvent[];
  readonly id: RoundId;
  readonly lead?: ReviewLead;
  readonly mergeBaseSha: Sha;
  readonly mode: RoundMode;
  readonly permission: RoundPermission;
  readonly post: PostMode;
  readonly prPatchId: Hash;
  readonly reviewedHeadSha: Sha;
  readonly selection: SelectionProvenance;
  readonly state: RoundState;
  /**
   * The files holding the round's review body and questions, or null where none were stored.
   */
  readonly texts: null | RoundTextFiles;
}

/**
 * Defines the place in a pull request's diff that an item is anchored to.
 */
export interface Anchor {
  /**
   * The commit the line and path are read at, since a line number and a path hold only at the
   * commit they were taken from.
   */
  readonly headSha: Sha;
  readonly line: number;
  readonly outdated: boolean;
  readonly path: string;
  readonly side: DiffSide;
}

/**
 * Defines where a posted item lives on GitHub.
 */
export interface PostedLocation {
  readonly commentId: number;
  readonly threadId: string;
}

/**
 * Defines the fields every pending item carries, whatever its origin and status.
 */
export interface PendingItemFields {
  readonly anchor: Anchor | null;
  readonly bodyFile: string;
  readonly contentHash: Hash;
  readonly key: ItemKey;
  readonly round: RoundId;
}

/**
 * Defines where a pending item came from.
 */
export type PendingOrigin =
  | {
      readonly item: FeedbackItemRecord;
      readonly origin: typeof ItemOrigin.Review;
      readonly severity?: never;
    }
  | {
      readonly item?: never;
      readonly origin: typeof ItemOrigin.Human;
      readonly severity?: never;
    }
  | {
      readonly item?: never;
      readonly origin: typeof ItemOrigin.Migrated;
      readonly severity: Severity;
    };

/**
 * Defines how far a pending item has gone toward GitHub.
 */
export type PendingStatus =
  | {
      readonly githubCommentId: number;
      /**
       * The mark that the item's comment was adopted from a pending review a person made, rather
       * than the round's own.
       */
      readonly isAdoptedFromOutside?: true;
      readonly payloadHash?: never;
      readonly reason?: never;
      readonly state: typeof PendingState.OnGithubPending;
    }
  | {
      readonly githubCommentId?: never;
      readonly isAdoptedFromOutside?: never;
      readonly payloadHash: Hash;
      readonly reason?: never;
      readonly state: typeof PendingState.Posting;
    }
  | {
      readonly githubCommentId?: never;
      readonly isAdoptedFromOutside?: never;
      readonly payloadHash?: never;
      readonly reason: WithholdReason;
      readonly state: typeof PendingState.Withheld;
    }
  | {
      readonly githubCommentId?: never;
      readonly isAdoptedFromOutside?: never;
      readonly payloadHash?: never;
      readonly reason?: never;
      readonly state: typeof PendingState.Drafted;
    };

/**
 * Defines an item a round formed that has not yet closed.
 */
export type PendingItem = PendingItemFields & PendingOrigin & PendingStatus;

/**
 * Defines how the author addressed a posted item.
 */
export type AddressedSubstate =
  | {
      readonly commit: Sha;
      readonly kind: typeof AddressedKind.Fixed;
      readonly link?: never;
      readonly reasoning?: never;
    }
  | {
      readonly commit?: never;
      readonly kind: typeof AddressedKind.Declined;
      readonly link?: never;
      readonly reasoning: string;
    }
  | {
      readonly commit?: never;
      readonly kind: typeof AddressedKind.Deferred;
      readonly link: string;
      readonly reasoning?: never;
    };

/**
 * Defines where the conversation on a posted item stands.
 */
export type ReplyState =
  | {
      readonly from: ResolvedFrom;
      readonly state: typeof ReplyStateKind.Resolved;
      readonly substate?: never;
    }
  | {
      readonly from?: never;
      readonly state: typeof ReplyStateKind.Addressed;
      readonly substate: AddressedSubstate;
    }
  | {
      readonly from?: never;
      readonly state: typeof ReplyStateKind.Open;
      readonly substate?: never;
    };

/**
 * Defines the fields every closed item carries, whatever its origin and status.
 */
export interface ClosedItemFields {
  readonly closedAt: Timestamp;
  readonly contentHash: Hash;
  readonly key: ItemKey;
  readonly round: RoundId;
}

/**
 * Defines where a closed item came from.
 */
export type ClosedOrigin =
  | {
      readonly classification: Classification;
      readonly origin: typeof ItemOrigin.Review;
      readonly severity: Severity;
    }
  | {
      readonly classification?: never;
      readonly origin: typeof ItemOrigin.Human;
      readonly severity?: never;
    }
  | {
      readonly classification?: never;
      readonly origin: typeof ItemOrigin.Migrated;
      readonly severity: Severity;
    }
  | {
      readonly classification?: never;
      readonly origin: typeof ItemOrigin.Review;
      readonly severity?: never;
    };

/**
 * Defines how an item closed.
 */
export type ClosedStatus =
  | {
      readonly closedAs: typeof ClosedState.DeferredToFollowUp;
      readonly followUp: string;
      readonly githubReviewId?: never;
      readonly item?: never;
      readonly location?: never;
      readonly overruledBy?: never;
      readonly reason?: never;
      readonly replyState?: never;
    }
  | {
      readonly closedAs: typeof ClosedState.Dropped;
      readonly followUp?: never;
      readonly githubReviewId?: never;
      readonly item?: never;
      readonly location?: never;
      readonly overruledBy: string;
      readonly reason: typeof DropReason.Overruled;
      readonly replyState?: never;
    }
  | {
      readonly closedAs: typeof ClosedState.Dropped;
      readonly followUp?: never;
      readonly githubReviewId?: never;
      readonly item?: never;
      readonly location?: never;
      readonly overruledBy?: never;
      readonly reason: UnnamedDropReason;
      readonly replyState?: never;
    }
  | {
      readonly closedAs: typeof ClosedState.FixedBeforePost;
      readonly followUp?: never;
      readonly githubReviewId?: never;
      readonly item?: never;
      readonly location?: never;
      readonly overruledBy?: never;
      readonly reason?: never;
      readonly replyState?: never;
    }
  | {
      readonly closedAs: typeof ClosedState.Posted;
      readonly followUp?: never;
      readonly githubReviewId: number;
      /**
       * The feedback item the closed item was formed from, kept only where the item was adopted
       * from a comment posted outside its round's own review or in a pending review a person made.
       */
      readonly item?: FeedbackItemRecord;
      readonly location: null | PostedLocation;
      readonly overruledBy?: never;
      readonly reason?: never;
      readonly replyState: null | ReplyState;
    };

/**
 * Defines an item that has left the ledger's pending list.
 */
export type ClosedItem = ClosedItemFields & ClosedOrigin & ClosedStatus;

/**
 * Defines the classes of write the ledger records in its list of writes.
 */
export type RecordedWriteClass = FormatOnlyClass | typeof ReviewWriteClass.Review;

/**
 * Defines the fields every recorded write carries, whatever state it is in.
 */
export interface WriteEventFields {
  readonly at: Timestamp;
  readonly payloadHash: Hash;
  readonly session: string;
  readonly target: WriteTarget;
  readonly writeClass: RecordedWriteClass;
}

/**
 * Defines a write to a pull request the ledger records by its payload hash: a review, or a
 * format-only write such as a thread reply, a conversation comment or an edit of a comment.
 */
export type WriteEvent = WriteEventFields &
  (
    | {
        readonly githubCommentId: null | number;
        readonly state: Exclude<WriteState, typeof WriteState.Posted>;
      }
    | {
        readonly githubCommentId: number;
        readonly state: typeof WriteState.Posted;
      }
  );

type WithoutStamp<Event> = Event extends unknown ? Omit<Event, 'at' | 'session'> : never;

/**
 * Defines a recorded write as a caller hands it to the ledger, before the ledger stamps its time
 * and session.
 */
export type NewWriteEvent = WithoutStamp<WriteEvent>;

/**
 * Defines one pull request's review ledger as its file stores it.
 */
export interface ReviewLedgerRecord {
  readonly closed: readonly ClosedItem[];
  /**
   * The moment the ledger recorded its pull request closing, or null where it recorded none.
   */
  readonly closedAt: null | Timestamp;
  readonly lastReconciled: null | Reconciliation;
  readonly owner: string;
  readonly pending: readonly PendingItem[];
  readonly pullRequest: number;
  /**
   * The path the ledger's corrupt file was moved to, or null where the ledger is not quarantined.
   */
  readonly quarantinedPath: null | string;
  readonly repository: string;
  readonly revision: number;
  readonly rounds: readonly Round[];
  readonly schemaVersion: typeof LatestLedgerSchemaVersion;
  /**
   * The recorded writes made to the pull request, one per payload hash.
   */
  readonly writes: readonly WriteEvent[];
}

/**
 * Defines the record that stands in a quarantined ledger's file, naming where its corrupt file was
 * moved.
 *
 * @see {@link LatestLedgerSchemaVersion} for the version the marker needs to survive older tooling.
 */
export type QuarantineMarkerRecord = ReviewLedgerRecord & { readonly quarantinedPath: string };

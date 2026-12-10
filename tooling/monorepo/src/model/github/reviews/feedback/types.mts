import type { Result } from '@tooling/lib/errors';

import type {
  FeedbackOrigin,
  FeedbackPlacement,
  FeedbackThreadSubject,
  PlainCodeInfoString,
  ReviewPlacementKind,
  SuggestionInfoString,
} from './constants.mts';
import type { FeedbackItem } from './feedback-item.mts';
import type { FeedbackMessages } from './feedback-messages.mts';
import type { FeedbackRating } from './feedback-rating.mts';
import type { FeedbackSet } from './feedback-set.mts';
import type {
  CollectedItem,
  FeedbackAnchor,
  FeedbackItemKind,
  FeedbackMessage,
  FeedbackSkipReason,
  FeedbackUnattributedReason,
  InventoryItem,
  SubmittedFeedbackReviewState,
} from './inventory.mts';
import type { FeedbackKind, ReviewLead } from './model.mts';
import type { NoticedFeedback } from './noticed-feedback.mts';
import type { ReviewRows } from './review-rows.mts';
import type {
  ComposedReviewFileSchema,
  FeedbackDraftSchema,
  FeedbackItemSchema,
} from './schemas.mts';
import type { AfterPushPolicy } from '../../../../config/pr-workflow.mts';
import type { CompositionPart } from '../../../../config/pull-requests/composition.mts';
import type {
  FeedbackSeverity,
  FeedbackSeverityBand,
} from '../../../../config/pull-requests/feedback/rating.mts';
import type {
  FeedbackAddressedState,
  FeedbackRenderingColumn,
  FeedbackRenderingHeadings,
  FeedbackRenderingVerbosity,
  FeedbackReviewTemplate,
} from '../../../../config/pull-requests/feedback/rendering.mts';
import type { FeedbackPoliciesByOrigin } from '../../../pr-workflow/types.mts';
import type {
  LedgeredFeedbackLedger,
  LedgeredFeedbackOptions,
} from '../../pull-requests/types.mts';
import type { DiffLines } from '../../unified-diff.mts';
import type { IClassificationRegistry } from '../classifications/index.mts';
import type { LedgerAvailability } from '../ledger/enums.mts';
import type { LedgerUnreadable } from '../ledger/index.mts';
import type { ReviewMarker } from '../review-gate/index.mts';
import type { z } from 'zod';

/**
 * Defines two items whose rows in a posted review body's tables match in all but their ids, by the
 * item whose row came first and the item whose row repeats it.
 */
export interface PostedReviewBodyRepeat {
  readonly kept: string;
  readonly repeated: string;
}

/**
 * Defines a run of lines of a posted review body, from its first line to its last, both included.
 */
export interface PostedReviewBodyRange {
  readonly first: number;
  readonly last: number;
}

/**
 * Defines the lines of a posted review body's table that may hold rows, from the first line up to
 * but not including the end.
 */
export interface PostedReviewBodyRowsRange {
  readonly end: number;
  readonly first: number;
}

/**
 * Describes the lines a candidate item row is read from.
 */
export interface PostedReviewBodyRowLines {
  readonly line: string;
  readonly next: string | undefined;
  readonly start: number;
}

/**
 * Defines a heading a review body places above one of its tables.
 */
export type ReviewBodyTableHeading =
  (typeof FeedbackRenderingHeadings)[keyof typeof FeedbackRenderingHeadings];

/**
 * Defines an item's row in a posted review body's table, located by the lines it spans.
 */
export type PostedReviewBodyRow = {
  readonly id: string;
  readonly start: number;
} & (
  | { readonly length: 1; readonly signature?: never }
  | { readonly length: 2; readonly signature: string }
);

/**
 * Defines a table in a posted review body, located by its heading and closing lines, with the rows
 * of the items it lists.
 */
export interface PostedReviewBodyTable {
  readonly closing: number;
  readonly heading: number;
  readonly rows: readonly PostedReviewBodyRow[];
}

/**
 * Defines a line of a posted review body's lead section that lists item ids under a label.
 */
export interface PostedReviewBodyLeadLine {
  readonly ids: readonly string[];
  readonly index: number;
  readonly prefix: string;
}

/**
 * Defines the places a posted review body lists item ids, as read from its lines.
 */
export interface PostedReviewBodyStructure {
  readonly leadRuns: readonly (readonly [
    PostedReviewBodyLeadLine,
    ...PostedReviewBodyLeadLine[],
  ])[];
  readonly tables: readonly PostedReviewBodyTable[];
}

/**
 * Defines one unanswered item or note by its id and the line that lists it.
 */
export interface UnansweredEntry {
  readonly id: string;
  /**
   * The item's id, a thread's `reply-to=<n>` token where it has one, its place where it has one,
   * and a review row's summary, or for a note, its node id, its place where it has one, and the
   * first line of its body.
   */
  readonly line: string;
}

/**
 * Defines the review feedback items addressed to the answering side that await its reply: those
 * whose latest message is not its own, and each self-review item that holds only its opening
 * message.
 */
export interface IUnansweredItems {
  readonly count: number;
  /**
   * The id and the line of each item.
   */
  readonly entries: readonly UnansweredEntry[];
  readonly ids: readonly string[];
  readonly isEmpty: boolean;
  readonly items: readonly InventoryItem[];
  /**
   * One line per item: its id, a thread's `reply-to=<n>` token where it has one, its place where it
   * has one, and a review row's summary.
   */
  readonly lines: readonly string[];
}

/**
 * Defines one row of a posted review's Other feedback table, as read back from the review's body.
 */
export interface OtherFeedbackRow {
  readonly id: string;
  /**
   * The line the row's place names, or null where it names only a file.
   */
  readonly line: null | number;
  readonly path: string;
  /**
   * The row's summary, with its cell's HTML read back as Markdown.
   */
  readonly text: string;
}

/**
 * Defines a row of an Other feedback table placed in the review that holds it, under its item id.
 */
export interface PlacedReviewRow {
  readonly itemId: string;
  readonly review: FeedbackReviewInput;
  readonly row: OtherFeedbackRow;
}

/**
 * Defines what {@link ReviewRows.of} is built over.
 */
export interface ReviewRowsData {
  /**
   * The login of the pull request's author.
   */
  readonly author: string;
  readonly messages: FeedbackMessages;
  readonly reviews: readonly FeedbackReviewInput[];
  /**
   * The login the feedback is read as.
   */
  readonly viewer: string;
}

/**
 * Defines where a submitted review's feedback is placed among a pull request's items, with its rows
 * and their origin where it is placed as rows.
 */
export type ReviewPlacement =
  | {
      readonly kind: typeof ReviewPlacementKind.Body;
      readonly origin?: never;
      readonly rows?: never;
    }
  | {
      readonly kind: typeof ReviewPlacementKind.None;
      readonly origin?: never;
      readonly rows?: never;
    }
  | {
      readonly kind: typeof ReviewPlacementKind.Rows;
      readonly origin: FeedbackOrigin;
      readonly rows: readonly PlacedReviewRow[];
    };

/**
 * Defines what a feedback set is built from.
 */
export interface FeedbackSetOptions {
  readonly items: readonly FeedbackItem[];
  readonly part: CompositionPart;
}

export type FeedbackDraftRecord = z.infer<typeof FeedbackDraftSchema>;

export type FeedbackItemRecord = z.infer<typeof FeedbackItemSchema>;

export type ComposedReviewFile = z.infer<typeof ComposedReviewFileSchema>;

/**
 * Defines the result of folding a lower-precedence set into a higher one.
 */
export interface FeedbackMerge {
  readonly contradictions: readonly FeedbackItem[];
  readonly merged: FeedbackSet;
  readonly remaining: FeedbackSet;
}

/**
 * Defines the record of a feedback item that carries an assessment, which is every kind of item but
 * a note or a proposal.
 */
export type AssessedFeedbackItemRecord = Exclude<
  FeedbackItemRecord,
  { kind: typeof FeedbackKind.Note | typeof FeedbackKind.Proposal }
>;

/**
 * Defines the record of a feedback draft that carries an assessment, which is every kind of draft
 * but a note.
 */
export type AssessedFeedbackDraftRecord = Exclude<
  FeedbackDraftRecord,
  { kind: typeof FeedbackKind.Note }
>;

/**
 * Defines the record of a feedback item of the {@link FeedbackKind.Proposal} kind, which carries no
 * severity and no assessment.
 */
export type ProposalFeedbackItemRecord = Extract<
  FeedbackItemRecord,
  { kind: typeof FeedbackKind.Proposal }
>;

/**
 * Defines a feedback item as a fold leaves it, with the id of every item the fold took into it.
 */
export interface FoldedFeedback {
  readonly ids: ReadonlySet<string>;
  readonly item: FeedbackItem;
}

/**
 * Defines the folded items of one part of a review, with the ids known to name more than one item.
 */
export interface FoldedFeedbackSetData {
  readonly ambiguousIds: ReadonlySet<string>;
  readonly entries: readonly FoldedFeedback[];
  readonly part: CompositionPart;
}

/**
 * Defines a lower folded item checked for collapsing into a higher one, under the ids known to be
 * ambiguous.
 */
export interface FoldCheck {
  readonly ambiguousIds: ReadonlySet<string>;
  readonly higher: FoldedFeedback;
  readonly lower: FoldedFeedback;
}

/**
 * Defines a lower folded item whose fold target is searched for, under the ids known to be
 * ambiguous.
 */
export interface FoldTargetSearch {
  readonly ambiguousIds: ReadonlySet<string>;
  readonly lower: FoldedFeedback;
}

export interface LowerPlacement {
  readonly entry: FoldedFeedback;
  readonly target: FoldedFeedback | null;
}

/**
 * Defines a higher folded item with the lower items folded into it.
 */
export interface FeedbackFold {
  readonly absorbed: readonly FoldedFeedback[];
  readonly higher: FoldedFeedback;
}

export interface KeptWithOptions {
  readonly entry: FoldedFeedback;
  readonly kept: readonly FoldedFeedback[];
}

/**
 * Defines what a draft is classified under when it is rated.
 */
export interface FeedbackClassification {
  /**
   * The band a lens or a rule states explicitly, which a band from the classification tree never
   * narrows.
   */
  readonly declaredBand?: FeedbackSeverityBand;
  /**
   * The registry the draft's bands are resolved through.
   */
  readonly registry?: IClassificationRegistry;
  /**
   * The least severity the draft is rated at, held within the band: it raises a lower rating from
   * the grid and never lowers a higher one. An affects cap can still drop the final rating below
   * it, though never below the floor of the classification the draft is tagged with.
   */
  readonly requestedSeverity?: FeedbackSeverity;
  /**
   * The tags of the rule the draft cites, whose bands apply together when the draft names no tag
   * of its own.
   */
  readonly ruleTags?: readonly string[];
}

/**
 * Defines what a {@link FeedbackRating} is built from.
 */
export interface FeedbackRatingOptions {
  readonly assessed: AssessedFeedbackDraftRecord;
  readonly classification: FeedbackClassification;
}

/**
 * Defines an assessed item's record checked against the rating it recomputes to, with the registry
 * its classification is looked up in.
 */
export interface SeverityRefusalCheck {
  readonly assessed: AssessedFeedbackItemRecord;
  readonly rating: FeedbackRating;
  readonly registry: IClassificationRegistry;
}

/**
 * Defines one feedback item as a rendered review lists it, with its re-review state.
 */
export interface RenderedReviewItem {
  readonly addressed?: FeedbackAddressedState;
  readonly id: string;
  readonly isNew?: boolean;
  readonly item: FeedbackItem;
  readonly link?: string;
  readonly replied?: boolean;
}

/**
 * Defines one cell of a feedback item's row in a review's table: its column and its content.
 */
export interface RenderedReviewCell {
  readonly column: FeedbackRenderingColumn;
  readonly content: string;
}

/**
 * Defines the fence a comment body posts a feedback item's snippet in.
 */
export interface CommentBodyOptions {
  readonly infoString: typeof PlainCodeInfoString | typeof SuggestionInfoString;
}

/**
 * Defines how a feedback item is laid out in a review's table.
 */
export interface DetailOptions {
  /**
   * Whether the item takes a second row, spanning the table, that holds its location and summary.
   */
  readonly detailed: boolean;
}

/**
 * Defines what a review is rendered from.
 */
export interface RenderedReviewOptions {
  readonly diffLines: DiffLines;
  readonly items: readonly RenderedReviewItem[];
  /**
   * The lead section the review body opens with, or undefined where the review has none.
   */
  readonly lead?: ReviewLead;
  readonly marker?: ReviewMarker;
  readonly summary?: string;
  readonly template: FeedbackReviewTemplate;
  readonly verbosity?: FeedbackRenderingVerbosity;
}

/**
 * Defines the placements under which a finding posts as a comment rather than in the body.
 */
export type ReviewCommentSubject = Exclude<FeedbackPlacement, typeof FeedbackPlacement.Body>;

/**
 * Defines a comment a rendered review posts beside its body, on a line or on a whole file.
 */
export type RenderedReviewComment =
  | {
      readonly body: string;
      readonly line: number;
      readonly path: string;
      readonly subject: typeof FeedbackPlacement.Line;
    }
  | {
      readonly body: string;
      readonly line?: never;
      readonly path: string;
      readonly subject: typeof FeedbackPlacement.File;
    };

/**
 * Defines where an item posts in a review, with the line it posts on where it takes one.
 */
export type FeedbackItemPlacement =
  | {
      readonly line: number;
      readonly placement: typeof FeedbackPlacement.Line;
    }
  | {
      readonly line?: never;
      readonly placement: Exclude<FeedbackPlacement, typeof FeedbackPlacement.Line>;
    };

/**
 * Defines a review's items divided between the comments they post as and the body's Other feedback
 * table.
 */
export interface RenderedReviewPartition {
  readonly comments: ReadonlyMap<string, RenderedReviewComment>;
  readonly other: readonly RenderedReviewItem[];
  readonly threaded: readonly RenderedReviewItem[];
}

/**
 * Defines a rendered review's item beside the comment it posts as.
 */
export interface ThreadedReviewItem {
  readonly comment: RenderedReviewComment;
  readonly entry: RenderedReviewItem;
}

/**
 * Defines a comment on a pull request, as the inventory reads it.
 */
export interface FeedbackCommentInput {
  /**
   * The comment author's login, or `ghost` where the account no longer exists.
   */
  readonly author: string;
  readonly body: string;
  readonly createdAt: string;
  /**
   * GitHub's database id of the comment, or null where GitHub reports none, since its GraphQL
   * schema declares the field nullable.
   */
  readonly id: null | number;
  /**
   * The comment's GraphQL node id, the only identity GitHub guarantees to exist.
   */
  readonly nodeId: string;
}

/**
 * Defines a review thread, as the inventory reads it.
 */
export interface FeedbackThreadInput {
  /**
   * The thread's submitted comments, oldest first.
   */
  readonly comments: readonly FeedbackCommentInput[];
  readonly id: string;
  readonly isOutdated: boolean;
  readonly isResolved: boolean;
  readonly line: null | number;
  readonly path: null | string;
  /**
   * The login of the account that resolved the thread, or null where the thread is open or GitHub
   * names no resolver, as it does for a deleted account.
   */
  readonly resolvedBy: null | string;
  readonly subjectType: FeedbackThreadSubject;
}

/**
 * Defines a review, as the inventory reads it.
 */
export interface FeedbackReviewInput {
  /**
   * The time the review was submitted.
   */
  readonly at: string;
  readonly author: string;
  readonly body: string;
  /**
   * GitHub's database id of the review, or null where GitHub reports none.
   */
  readonly id: null | number;
  /**
   * The review's GraphQL node id, the only identity GitHub guarantees to exist.
   */
  readonly nodeId: string;
  readonly state: SubmittedFeedbackReviewState;
}

/**
 * Defines a comment in the viewer's pending review, which GitHub shows only to its author, with the
 * node id of the review that holds it.
 */
export interface FeedbackPendingCommentInput extends FeedbackCommentInput {
  readonly line: null | number;
  readonly path: null | string;
  readonly reviewNodeId: string;
}

/**
 * Defines everything the inventory reads about a pull request's feedback.
 */
export interface PullRequestFeedbackInput {
  readonly author: string;
  /**
   * The ids of the comments a review-origin ledger item or a recorded write already accounts for,
   * which are therefore not notes.
   */
  readonly claimedCommentIds: ReadonlySet<number>;
  readonly comments: readonly FeedbackCommentInput[];
  /**
   * The state of the review ledger the claimed ids were read from, or
   * {@link LedgerAvailability.Absent} where no ledger was read.
   *
   * The state decides whether an unclaimed pending comment can be attributed at all.
   */
  readonly ledgerAvailability: LedgerAvailability;
  readonly pendingComments: readonly FeedbackPendingCommentInput[];
  readonly reviews: readonly FeedbackReviewInput[];
  readonly threads: readonly FeedbackThreadInput[];
  readonly viewer: string;
}

/**
 * Defines a pending comment of the viewer's on the viewer's own pull request.
 *
 * Such a comment is the viewer's own note only where the ledger is present, no review-origin ledger
 * item and no recorded write claims the comment, and nothing marks it as the tool's.
 */
export interface FeedbackNote {
  readonly anchor: FeedbackAnchor | null;
  readonly body: string;
  readonly id: null | number;
  readonly nodeId: string;
}

/**
 * Defines a pending comment of the viewer's beside the reason it is unattributed, which is `null`
 * where the comment is a note.
 */
export interface PendingAttribution {
  readonly comment: FeedbackPendingCommentInput;
  readonly reason: FeedbackUnattributedReason | null;
}

/**
 * Defines an unclaimed pending comment of the viewer's that cannot be shown to be the viewer's own
 * note, with the reason and the node id of the review that holds it.
 */
export interface FeedbackUnattributed extends FeedbackNote {
  readonly reason: FeedbackUnattributedReason;
  readonly reviewNodeId: string;
}

/**
 * Defines a feedback item left out of the collected items, with the reason it was left out.
 */
export interface SkippedFeedbackItem {
  readonly id: string;
  readonly kind: FeedbackItemKind;
  readonly reason: FeedbackSkipReason;
}

/**
 * Defines a feedback message together with its body.
 */
export interface SourcedMessage extends FeedbackMessage {
  readonly body: string;
  /**
   * Whether the message is never feedback and takes no reply: a message from a login in
   * {@link FeedbackNoiseLogins}, or a review body by which a bot reports that it could not review.
   */
  readonly isNoise: boolean;
  /**
   * GitHub's database id of the comment or review the message comes from, or null where GitHub
   * reports none.
   */
  readonly numericId: null | number;
}

/**
 * Defines the author whose item a reply may answer, and the earlier messages that decide it where
 * the reply mentions nobody.
 */
export interface FeedbackReplyToOptions {
  readonly author: string;
  readonly earlier: readonly SourcedMessage[];
}

/**
 * Defines what {@link AwaitingReplies.of} is built over.
 */
export interface AwaitingRepliesData {
  readonly input: PullRequestFeedbackInput;
  readonly messages: FeedbackMessages;
  readonly rows: ReviewRows;
  readonly threadItems: readonly CollectedItem[];
}

/**
 * Defines a feedback item whose messages carry their bodies.
 */
export interface SourcedItem extends Omit<CollectedItem, 'body' | 'hasNumericIds' | 'messages'> {
  readonly messages: readonly [SourcedMessage, ...SourcedMessage[]];
}

/**
 * Defines what an item of pull request feedback awaiting a reply is built from, beside the message
 * that opens it.
 */
export interface AwaitedItemOptions extends Pick<InventoryItem, 'id' | 'kind' | 'origin'> {
  readonly replies: readonly SourcedMessage[];
}

/**
 * Defines the review's message and the origin a review row's item is built from.
 */
export interface ReviewRowItemOptions extends Pick<InventoryItem, 'origin'> {
  readonly message: SourcedMessage;
}

/**
 * Defines a feedback item beside the messages of it that survive the noise and acknowledgment
 * filters.
 */
export interface FilteredItem {
  readonly item: SourcedItem;
  readonly kept: readonly SourcedMessage[];
}

/**
 * Defines what a pull request's collected feedback answers.
 */
export interface IFeedbackInventory {
  /**
   * The item ids of the review rows a conversation comment answers, the viewer's own reviews
   * included and dismissed reviews left out.
   */
  readonly answeredRowIds: ReadonlySet<string>;
  /**
   * The feedback items from anyone whose latest message is neither the viewer's nor the pull
   * request author's, and each self-review item that holds only its opening message.
   *
   * A resolved thread is included unless the reviewer who opened it resolved it, and a dismissed
   * review is left out.
   */
  readonly awaitingReply: readonly InventoryItem[];
  readonly items: readonly CollectedItem[];
  readonly notes: readonly FeedbackNote[];
  /**
   * The viewer's pending comments on the viewer's own pull request, each one claimed or not, and
   * none where the viewer is not the author.
   */
  readonly ownPendingComments: readonly FeedbackNote[];
  readonly skipped: readonly SkippedFeedbackItem[];
  readonly unanswered: IUnansweredItems;
  readonly unattributed: readonly FeedbackUnattributed[];
  /**
   * The unresolved threads whose only message is the viewer's own.
   */
  readonly unrepliedOwn: readonly CollectedItem[];
}

/**
 * Defines the pull request whose feedback is read, by owner, repository and number.
 */
export interface FeedbackInventoryCoordinates {
  readonly owner: string;
  readonly pullRequest: number;
  readonly repo: string;
}

/**
 * Defines the two reads of a pull request's feedback that the inventory is built from.
 */
export interface FeedbackInventorySource<Failure extends Error> {
  getPullRequestFeedback(
    options: FeedbackInventoryCoordinates,
  ): Result<
    Omit<PullRequestFeedbackInput, 'claimedCommentIds' | 'ledgerAvailability' | 'threads'>,
    Failure
  >;
  getReviewThreads(
    options: FeedbackInventoryCoordinates,
  ): Result<readonly FeedbackThreadInput[], Failure>;
}

/**
 * Defines what a read of a pull request's feedback inventory is made from.
 */
export type FeedbackInventoryReadOptions<Failure extends Error> = (
  | {
      readonly claimedCommentIds: ReadonlySet<number>;
      readonly ledgerAvailability: LedgerAvailability;
    }
  | {
      readonly claimedCommentIds?: never;
      readonly ledgerAvailability?: never;
    }
) & {
  readonly coordinates: FeedbackInventoryCoordinates;
  readonly source: FeedbackInventorySource<Failure>;
};

/**
 * Defines a pull request's feedback inventory beside the pull request's author and the viewer it
 * was read as.
 */
export interface FeedbackInventoryReading {
  readonly author: string;
  readonly inventory: IFeedbackInventory;
  readonly viewer: string;
}

/**
 * Defines the unanswered feedback of one origin, under the policy that origin takes.
 */
export interface NoticedFeedbackGroup {
  readonly entries: readonly UnansweredEntry[];
  readonly origin: FeedbackOrigin;
  readonly policy: AfterPushPolicy;
}

/**
 * Defines what {@link NoticedFeedback.of} builds the groups from.
 */
export interface NoticedFeedbackOptions {
  readonly policies: FeedbackPoliciesByOrigin;
  readonly pullRequest: number;
  readonly reading: FeedbackInventoryReading;
}

/**
 * Defines what a {@link NoticedFeedback} holds.
 */
export interface NoticedFeedbackState {
  /**
   * The unanswered review items, each carrying its origin.
   */
  readonly items: readonly CollectedItem[];
  readonly notes: readonly FeedbackNote[];
  readonly policies: FeedbackPoliciesByOrigin;
  readonly pullRequest: number;
}

/**
 * Defines a group as {@link NoticedFeedbackJson} lists it, with the number of its items.
 */
export interface NoticedFeedbackGroupJson extends NoticedFeedbackGroup {
  readonly count: number;
}

/**
 * Defines the noticed feedback of one pull request as a single JSON value.
 */
export interface NoticedFeedbackJson {
  readonly groups: readonly NoticedFeedbackGroupJson[];
  readonly pullRequest: number;
}

/**
 * Defines what {@link NoticedFeedback.read} reads a pull request's feedback from, and the policies
 * it groups the feedback under.
 */
export interface NoticedFeedbackReadOptions<
  Failure extends Error,
  Ledger extends LedgeredFeedbackLedger,
> extends LedgeredFeedbackOptions<Failure, Ledger> {
  readonly policies: FeedbackPoliciesByOrigin;
}

/**
 * Defines the result of {@link NoticedFeedback.read}: the noticed feedback or the failure of the
 * read, beside the failure to read the review ledger.
 */
export interface NoticedFeedbackReading<Failure extends Error> {
  /**
   * The failure to read the review ledger, or null where it was read.
   */
  readonly failure: LedgerUnreadable | null;
  readonly noticed: Result<NoticedFeedback, Failure>;
}

/**
 * Defines the similarity threshold a summary match is judged at.
 */
export interface SummaryMatchingOptions {
  readonly threshold: number;
}

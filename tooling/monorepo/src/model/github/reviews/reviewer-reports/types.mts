import type { Result } from '@tooling/lib/errors';

import type { ReaderDraftsRefusal } from './errors.mts';
import type { FeedbackSeverity } from '../../../../config/pull-requests/feedback/rating.mts';
import type {
  ReaderDraftsAgentType,
  ReaderDraftsPart,
  ReaderDraftsRole,
} from '../../../../config/pull-requests/reader-drafts.mts';
import type { ReviewProcedureRecord } from '../../../../config/pull-requests/review-procedure-events.mts';
import type { SessionTranscript } from '../../../claude/index.mts';
import type { FeedbackItem } from '../feedback/feedback-item.mts';

/**
 * Defines the reading of a reviewer subagent's final message that tells whether it is a report,
 * and whether it is an error notice.
 */
export interface IReviewerReportMessage {
  readonly isError: boolean;
  readonly isReport: boolean;
}

/**
 * Defines the reading of a reviewer agent's launch prompt.
 */
export interface IReviewerLaunch {
  readonly pullRequest: null | number;
  /**
   * The pull requests the launch prompt names, one or several, and none where it names no pull
   * request.
   */
  readonly pullRequests: readonly number[];
}

/**
 * Defines the review procedure log records to search, and the pull request whose reviewer launch
 * they are searched for.
 */
export interface ReviewerLaunchQuery {
  readonly pullRequest: number;
  readonly records: readonly ReviewProcedureRecord[];
}

/**
 * Defines what a pull request's reader drafts are resolved from.
 */
export interface ReaderDraftsSource {
  /**
   * The directory each part's file is written under.
   */
  readonly directory: string;
  readonly pullRequest: number;
  /**
   * The agent ids of the review readers whose drafts are read.
   */
  readonly readers: readonly string[];
  readonly transcripts: Iterable<SessionTranscript>;
  /**
   * The agent ids of the feedback triagers whose drafts are read as the correctness set.
   */
  readonly triagers: readonly string[];
}

/**
 * Defines the review reader or feedback triager a draft count or a problem is attributed to.
 */
export interface ReaderDraftsReader {
  readonly agentId: string;
  readonly agentType: ReaderDraftsAgentType;
  readonly role: ReaderDraftsRole;
}

/**
 * Defines the copies of one named agent's transcript, with the role it was named under and the
 * pull request its launch has to name.
 */
export interface ReaderDraftsCopies extends Pick<ReaderDraftsSource, 'pullRequest'> {
  readonly agentId: string;
  readonly copies: readonly SessionTranscript[];
  readonly role: ReaderDraftsRole;
}

/**
 * Defines the last report of a named agent, as its transcripts hold it.
 */
export interface ReaderDraftsReport {
  /**
   * The instant the agent was launched, in epoch milliseconds, ranking last where its transcript
   * records no start.
   */
  readonly launchedAt: number;
  readonly message: null | string;
  readonly reader: ReaderDraftsReader;
  readonly served: readonly number[];
}

/**
 * Defines one filesystem step of writing the drafts, with the path its failure is reported against.
 */
export interface ReaderDraftsWriteStep {
  readonly path: string;
  readonly run: () => void;
}

/**
 * Defines one part, with the path of the file its drafts are written to.
 */
export interface ReaderDraftsWrittenPart {
  readonly part: ReaderDraftsPart;
  readonly path: string;
}

/**
 * Defines one part's draft entries with their ids assigned, beside the path of the file they are
 * written to.
 */
export interface ReaderDraftsOutput extends ReaderDraftsWrittenPart {
  readonly entries: readonly ReaderDraftsNumberedEntry[];
}

/**
 * Defines the parts whose drafts were written, each with the path of its file.
 */
export type ReaderDraftsWritten = readonly ReaderDraftsWrittenPart[];

/**
 * Defines the number of drafts one agent contributed to a part.
 */
export interface ReaderDraftsPartCount {
  readonly count: number;
  readonly part: ReaderDraftsPart;
}

/**
 * Defines the validated drafts of each part.
 */
export type ReaderDraftsPartItems = Readonly<
  Record<ReaderDraftsPart, readonly ReaderDraftsEntry[]>
>;

/**
 * Defines a validated draft as its rated feedback item, beside the severity a badge opening its
 * body stated.
 */
export interface ReaderDraftsEntry {
  /**
   * The severity the badge a draft's body opened with stated, or null where the body opened with
   * no badge.
   */
  readonly badgeSeverity: FeedbackSeverity | null;
  readonly item: FeedbackItem;
}

/**
 * Defines a draft entry with its assigned id and the agent that reported it.
 */
export interface ReaderDraftsNumberedEntry extends ReaderDraftsEntry {
  readonly id: string;
  readonly reader: ReaderDraftsReader;
}

/**
 * Defines a draft's body with any leading severity badge removed, beside the severity that badge
 * stated.
 */
export interface ReaderDraftsBadgedBody {
  readonly badgeSeverity: FeedbackSeverity | null;
  readonly body: string;
}

/**
 * Defines the kinds of problem that keep the reader drafts from being written.
 */
export const ReaderDraftsProblemKind = Object.freeze({
  CarriesId: 'carries-id',
  ExtraBlocks: 'extra-blocks',
  InvalidBlock: 'invalid-block',
  InvalidDraft: 'invalid-draft',
  MissingBlock: 'missing-block',
  OutputExists: 'output-exists',
  UnknownClassification: 'unknown-classification',
  UnknownReader: 'unknown-reader',
  UnservedBlock: 'unserved-block',
  Unwritable: 'unwritable',
} as const);

export type ReaderDraftsProblemKind =
  (typeof ReaderDraftsProblemKind)[keyof typeof ReaderDraftsProblemKind];

/**
 * Defines why an agent named as a reader or a triager could not be read as one.
 */
export const ReaderDraftsUnknownReason = Object.freeze({
  NotAReader: 'not-a-reader',
  NoTranscript: 'no-transcript',
  OtherPullRequest: 'other-pull-request',
} as const);

export type ReaderDraftsUnknownReason =
  (typeof ReaderDraftsUnknownReason)[keyof typeof ReaderDraftsUnknownReason];

/**
 * Defines a problem that keeps the reader drafts from being written, told apart by its
 * {@link ReaderDraftsProblemKind}.
 */
export type ReaderDraftsProblem =
  | {
      readonly agentId: string;
      readonly classification?: never;
      readonly count?: never;
      readonly detail?: never;
      readonly id?: never;
      readonly index?: never;
      readonly kind: typeof ReaderDraftsProblemKind.UnknownReader;
      readonly part?: never;
      readonly path?: never;
      readonly pullRequest: number;
      readonly reader?: never;
      readonly reason: ReaderDraftsUnknownReason;
      readonly role: ReaderDraftsRole;
    }
  | {
      readonly agentId?: never;
      readonly classification: string;
      readonly count?: never;
      readonly detail?: never;
      readonly id?: never;
      /**
       * The position of the draft within its part, counted from zero.
       */
      readonly index: number;
      readonly kind: typeof ReaderDraftsProblemKind.UnknownClassification;
      readonly part: ReaderDraftsPart;
      readonly path?: never;
      readonly pullRequest?: never;
      readonly reader: ReaderDraftsReader;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count: number;
      readonly detail?: never;
      readonly id?: never;
      readonly index?: never;
      readonly kind: typeof ReaderDraftsProblemKind.ExtraBlocks;
      readonly part?: never;
      readonly path?: never;
      readonly pullRequest?: never;
      readonly reader: ReaderDraftsReader;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count?: never;
      readonly detail: string;
      readonly id?: never;
      /**
       * The position of the draft within its part, counted from zero.
       */
      readonly index: number;
      readonly kind: typeof ReaderDraftsProblemKind.InvalidDraft;
      readonly part: ReaderDraftsPart;
      readonly path?: never;
      readonly pullRequest?: never;
      readonly reader: ReaderDraftsReader;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count?: never;
      readonly detail: string;
      readonly id?: never;
      readonly index?: never;
      readonly kind: typeof ReaderDraftsProblemKind.InvalidBlock;
      readonly part?: never;
      readonly path?: never;
      readonly pullRequest?: never;
      readonly reader: ReaderDraftsReader;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count?: never;
      readonly detail: string;
      readonly id?: never;
      readonly index?: never;
      readonly kind: typeof ReaderDraftsProblemKind.Unwritable;
      readonly part?: never;
      readonly path: string;
      readonly pullRequest?: never;
      readonly reader?: never;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count?: never;
      readonly detail?: never;
      readonly id: string;
      /**
       * The position of the draft within its part, counted from zero.
       */
      readonly index: number;
      readonly kind: typeof ReaderDraftsProblemKind.CarriesId;
      readonly part: ReaderDraftsPart;
      readonly path?: never;
      readonly pullRequest?: never;
      readonly reader: ReaderDraftsReader;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count?: never;
      readonly detail?: never;
      readonly id?: never;
      readonly index?: never;
      readonly kind: typeof ReaderDraftsProblemKind.MissingBlock;
      readonly part?: never;
      readonly path?: never;
      readonly pullRequest?: never;
      readonly reader: ReaderDraftsReader;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count?: never;
      readonly detail?: never;
      readonly id?: never;
      readonly index?: never;
      readonly kind: typeof ReaderDraftsProblemKind.OutputExists;
      readonly part?: never;
      readonly path: string;
      readonly pullRequest?: never;
      readonly reader?: never;
      readonly reason?: never;
      readonly role?: never;
    }
  | {
      readonly agentId?: never;
      readonly classification?: never;
      readonly count?: never;
      readonly detail?: never;
      readonly id?: never;
      readonly index?: never;
      readonly kind: typeof ReaderDraftsProblemKind.UnservedBlock;
      readonly part?: never;
      readonly path?: never;
      readonly pullRequest: number;
      readonly reader: ReaderDraftsReader;
      readonly reason?: never;
      readonly role?: never;
    };

/**
 * Defines the problem of an agent named as a reader or a triager that could not be read as one.
 */
export type ReaderDraftsUnknownReader = Extract<
  ReaderDraftsProblem,
  { readonly kind: typeof ReaderDraftsProblemKind.UnknownReader }
>;

/**
 * Defines the outcome of resolving one named agent: its report, or the problem that kept it from
 * being read.
 */
export type ReaderDraftsResolution =
  | { readonly problem: ReaderDraftsUnknownReader; readonly report?: never }
  | { readonly problem?: never; readonly report: ReaderDraftsReport };

/**
 * Defines the candidate drafts one part of an agent's drafts block holds, before validation.
 */
export interface ReaderDraftsPartSource {
  readonly candidates: readonly unknown[];
  readonly part: ReaderDraftsPart;
  readonly reader: ReaderDraftsReader;
}

/**
 * Defines the draft entries of one part that passed validation, beside the problems the others
 * raised.
 */
export interface ReaderDraftsPartReading {
  readonly items: readonly ReaderDraftsEntry[];
  readonly problems: readonly ReaderDraftsProblem[];
}

/**
 * Defines one agent's validated drafts in each part, beside the problems its report raised.
 */
export interface ReaderDraftsReading {
  readonly items: ReaderDraftsPartItems;
  readonly problems: readonly ReaderDraftsProblem[];
  readonly reader: ReaderDraftsReader;
}

/**
 * Defines one json block a report holds under a drafts heading.
 */
export interface DraftsBlock {
  readonly code: string;
  /**
   * The pull request the block's heading names, or null for a block under the plain drafts
   * heading.
   */
  readonly pullRequest: null | number;
}

/**
 * Defines the candidate drafts a drafts block holds in each part, before any draft is validated.
 */
export type DraftsBlockParts = Readonly<Record<ReaderDraftsPart, readonly unknown[]>>;

/**
 * Defines the text of one drafts block, with the role whose parts it is read for.
 */
export interface DraftsBlockSource {
  readonly code: string;
  readonly role: ReaderDraftsRole;
}

/**
 * Defines the drafts blocks one reading is drawn from, with the role whose parts they are read
 * for.
 */
export interface DraftsBlockSelection {
  readonly blocks: readonly DraftsBlock[];
  readonly role: ReaderDraftsRole;
}

/**
 * Defines the pull request whose drafts are read from a report, with the role of the agent that
 * wrote it.
 */
export interface DraftsBlockQuery {
  readonly pullRequest: number;
  readonly role: ReaderDraftsRole;
  /**
   * The pull requests the agent that wrote the report reviews.
   */
  readonly served: readonly number[];
}

/**
 * Defines a problem that keeps a report's drafts from being read, told apart by its
 * {@link ReaderDraftsProblemKind}.
 */
export type DraftsBlockProblem =
  | {
      readonly count: number;
      readonly detail?: never;
      readonly kind: typeof ReaderDraftsProblemKind.ExtraBlocks;
    }
  | {
      readonly count?: never;
      readonly detail: string;
      readonly kind: typeof ReaderDraftsProblemKind.InvalidBlock;
    }
  | {
      readonly count?: never;
      readonly detail?: never;
      readonly kind: typeof ReaderDraftsProblemKind.MissingBlock;
    };

/**
 * Defines the outcome of reading a report's drafts for one pull request: the parts of its one
 * drafts block, or the problem that kept them from being read.
 */
export type DraftsBlockReading =
  | { readonly parts: DraftsBlockParts; readonly problem?: never }
  | { readonly parts?: never; readonly problem: DraftsBlockProblem };

/**
 * Defines the drafts blocks a report's text holds, as a caller reads them for one role or for one
 * pull request.
 */
export interface IDraftsBlocks {
  /**
   * Reads the parts of each block under the plain drafts heading that is valid for the role, and
   * passes over every block that is not.
   */
  readableFor(role: ReaderDraftsRole): readonly DraftsBlockParts[];
  /**
   * Reads the parts of the one drafts block the report holds for a pull request, or the problem
   * that keeps them from being read.
   *
   * An agent that reviews one pull request may write its block under either heading, and one that
   * reviews several writes each block under the heading of its own pull request.
   */
  readingFor(query: DraftsBlockQuery): DraftsBlockReading;
  /**
   * Lists the pull requests the report holds a drafts block for although the agent does not review
   * them, one entry per block.
   *
   * @param {readonly number[]} served The pull requests the agent reviews.
   */
  unservedBy(served: readonly number[]): readonly number[];
}

/**
 * Defines the drafts a pull request's named review readers and feedback triagers reported, as a
 * caller counts, checks and writes them.
 */
export interface IReaderDrafts {
  /**
   * Every problem found in resolving the named agents and validating their drafts.
   */
  readonly problems: readonly ReaderDraftsProblem[];
  /**
   * The draft counts of each agent, a line each, then a line for each draft whose body opened with
   * a badge that disagreed with its rated severity, followed by the path of each part's file.
   */
  readonly summary: string;
  /**
   * Writes the drafts of each part a named agent's role holds, with ids assigned, to its file under
   * the source's directory, and refuses where any problem was found or any of those files already
   * exists.
   *
   * An existing file is never overwritten: an id, once assigned, is never renumbered, because
   * review comments already posted refer to findings by it.
   */
  write(): Result<ReaderDraftsWritten, ReaderDraftsRefusal>;
}

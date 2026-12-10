import { ReviewWriteClass } from './review-write-classes.mts';

/**
 * Defines the reasons a write on a pull request is held.
 */
export const ReviewWriteHold = Object.freeze({
  /**
   * A review or review comment posted while a review skill's capture is holding.
   *
   * By product decision a developer's own review, through the MCP server or `gh`, is never held
   * except while a review skill's capture holds.
   */
  CapturedReview: 'captured-review',
  /**
   * A write the ledger records as already posted, which by product decision is refused so the pull
   * request never carries a second copy.
   */
  DuplicateWrite: 'duplicate-write',
  /**
   * A REST delete of a pull request comment run by hand rather than through the recorded route.
   */
  HandRunCommentDelete: 'hand-run-comment-delete',
  /**
   * A write whose earlier post GitHub may have carried out: the command ended with no exit status,
   * or it exited zero and its response could not be read.
   */
  UnknownWriteOutcome: 'unknown-write-outcome',
  UnrecordedFormatOnly: 'unrecorded-format-only',
} as const);

export type ReviewWriteHold = (typeof ReviewWriteHold)[keyof typeof ReviewWriteHold];

/**
 * Defines the `pr-feedback` subcommand that formats each write class needing nothing more.
 *
 * By product decision a reply, a comment or an edit is only formatted before it posts, with no
 * converter, no reviewer report and no review round behind it.
 */
export const FormatOnlySubcommands = Object.freeze({
  [ReviewWriteClass.Comment]: 'comment',
  [ReviewWriteClass.Edit]: 'edit',
  [ReviewWriteClass.Reply]: 'reply',
} as const);

/**
 * Defines the hold that refuses each write class a session runs by hand.
 */
export const HandRunRefusedHolds = Object.freeze({
  [ReviewWriteClass.CommentDelete]: ReviewWriteHold.HandRunCommentDelete,
} as const);

/**
 * Defines a write class that is refused when a session runs it by hand.
 */
export type HandRunRefusedClass = keyof typeof HandRunRefusedHolds;

/**
 * Defines a write class that needs only formatting before it posts.
 */
export type FormatOnlyClass = keyof typeof FormatOnlySubcommands;

/**
 * Defines a `pr-feedback` subcommand that formats a write needing nothing more.
 */
export type FormatOnlySubcommand = (typeof FormatOnlySubcommands)[FormatOnlyClass];

/**
 * Defines the text that opens the refusal for each reason a write on a pull request is held.
 */
export const ReviewWriteRefusalOpenings = Object.freeze({
  [ReviewWriteHold.CapturedReview]:
    'review-write-gate: this review post is held, because the developer has typed no prompt ' +
    'since a capture opened for a review skill',
  [ReviewWriteHold.DuplicateWrite]:
    'review-write-gate: this write was already posted through `pr-feedback`, so posting it ' +
    'again would put a second copy on the pull request.',
  [ReviewWriteHold.HandRunCommentDelete]:
    'review-write-gate: a hand-run REST delete of a pull request comment is refused, because ' +
    'it leaves the review ledger and the posted review body pointing at a comment that is gone. ' +
    'Run `yarn workspace @tooling/agents repair-duplicates --pull-request <n> [--dry-run]`, the ' +
    'recorded route, which deletes a duplicate comment and repairs the ledger and the body.',
  [ReviewWriteHold.UnknownWriteOutcome]:
    'through `pr-feedback` ended with no result, so it may already be on the pull request. Run',
  [ReviewWriteHold.UnrecordedFormatOnly]:
    "is not one the pull request's review ledger recorded. Post it through",
} as const satisfies Record<ReviewWriteHold, string>);

/**
 * Defines the close of a captured review's refusal, which tells the developer when a review of
 * their own can post.
 */
export const ReviewWriteCapturedReviewTail =
  'A developer who asks for a review themselves can post it after typing a new prompt.';

/**
 * Defines the close of an unrecorded format-only write's refusal, after the `pr-feedback`
 * subcommand it names.
 */
export const ReviewWriteFormatOnlyTail =
  'which applies the template and posts the body as written, with no converter, no reviewer ' +
  'report and no round.';

/**
 * Defines the close of an unknown-outcome refusal, after the `pr-feedback` subcommand it names.
 */
export const ReviewWriteUnknownOutcomeTail =
  'again with `--confirmed-absent` once the pull request shows the earlier post did not land; ' +
  'where it did land, post nothing.';

/**
 * Defines the note appended to a refusal whose denied call was captured.
 */
export const ReviewWriteCapturedNote =
  ' The denied call was captured for this session, so nothing it found is lost.';

/**
 * Defines the note appended to a refusal the gate only warns with.
 */
export const ReviewWriteWarningNote =
  ' This gate is in `warn` mode, so the call goes through and nothing needs to be done about ' +
  "this notice; `deny` is the mode that enforces it. A captured review's refusal is satisfied " +
  'by composing the capture into a review through `pr-reviewing`, and a reply, comment or edit ' +
  'refusal by posting through `pr-feedback`.';

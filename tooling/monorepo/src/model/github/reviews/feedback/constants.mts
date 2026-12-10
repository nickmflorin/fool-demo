import { escapeRegExp } from '@tooling/lib/regexp';

import { feedbackSeverityRankOf } from '../../../../config/pull-requests/feedback/rating.mts';
import { FeedbackRenderingHeadings } from '../../../../config/pull-requests/feedback/rendering.mts';

import { FeedbackRelationToLead, FeedbackSourceKind, FeedbackVerdict } from './model.mts';

/**
 * Defines the outcome a set of feedback calls for when a review is submitted.
 */
export const FeedbackReviewEvent = Object.freeze({
  Approve: 'APPROVE',
  RequestChanges: 'REQUEST_CHANGES',
} as const);

export type FeedbackReviewEvent = (typeof FeedbackReviewEvent)[keyof typeof FeedbackReviewEvent];

/**
 * Defines the least severity rank at which an assessed item calls for a review to request changes.
 */
export const RequestChangesRank = feedbackSeverityRankOf('fix');

/**
 * Defines the source that marks feedback as the developer's own request.
 */
export const DeveloperRequestSource = Object.freeze({
  identity: 'developer',
  kind: FeedbackSourceKind.Request,
});

/**
 * Defines, for each relation an item can hold to a review's lead section, the label that lists the
 * item's id in that section, or null where the section leaves the item out, and the lines its
 * inline comment closes with.
 */
export const FeedbackRelationsToLead = {
  [FeedbackRelationToLead.HoldsEitherWay]: { commentLines: [], label: 'Hold either way' },
  [FeedbackRelationToLead.IsLead]: { commentLines: [], label: null },
  [FeedbackRelationToLead.MootIfAdopted]: {
    commentLines: ['Moot if the lead ask is adopted.'],
    label: 'Moot if adopted',
  },
} as const satisfies Record<
  FeedbackRelationToLead,
  { readonly commentLines: readonly string[]; readonly label: null | string }
>;

/**
 * Defines the text between the item ids listed on one line of a review's lead section.
 */
export const LeadIdSeparator = ', ';

/**
 * Defines how a contradicting item is settled against the rule or lens it contradicts.
 *
 * The item's evidence settles it, never which reviewer found it. A rule is a team's choice about
 * conventions, while a failing input is a fact about behavior that no rule can make pass.
 */
export const ContradictionTier = Object.freeze({
  NeedsDecision: 'needs-decision',
  Overruled: 'overruled',
  Survives: 'survives',
} as const);

export type ContradictionTier = (typeof ContradictionTier)[keyof typeof ContradictionTier];

/**
 * Defines the tier a contradicting item with a failing input takes, by its verdict.
 *
 * Such an item is never overruled, because no rule can make a failing input pass, and one a
 * refutation has not settled is put to the developer rather than dropped.
 */
export const FailingInputTierByVerdict = {
  [FeedbackVerdict.Confirmed]: ContradictionTier.Survives,
  [FeedbackVerdict.Contested]: ContradictionTier.NeedsDecision,
  [FeedbackVerdict.Latent]: ContradictionTier.Survives,
  [FeedbackVerdict.Refuted]: ContradictionTier.Survives,
  [FeedbackVerdict.Unrefuted]: ContradictionTier.NeedsDecision,
} as const satisfies Record<FeedbackVerdict, ContradictionTier>;

/**
 * Defines the text between the bodies a fold joins into one.
 */
export const FoldedBodySeparator = '\n\n';

/**
 * Defines the least summary similarity at which two items on the same line of one file are folded
 * as alike.
 *
 * The threshold is looser than the one for items anywhere in a file, because the path and the exact
 * line already agree, so a looser match is enough to tell one finding worded two ways from two
 * findings that share a line.
 */
export const SameLineSummaryThreshold = 0.4;

/**
 * Defines the table cell text for a value an item does not have.
 */
export const AbsentCell = '-';

/**
 * Defines the table cell text for a flag that holds.
 */
export const AffirmativeCell = 'yes';

export const NoteLabel = 'note';

/**
 * Defines the label that marks an item the review doubts, wherever the rendered review shows it.
 */
export const QuestionableLabel = 'Questionable';

/**
 * Defines the text that follows the id in a compact item's id cell where the review doubts the
 * item.
 */
export const ReviewBodyQuestionableMark = `<br><strong>${QuestionableLabel}</strong>`;

/**
 * Defines the run of whitespace and punctuation that ends a message's text.
 */
export const TrailingPunctuationPattern = /[\s.!,]+$/u;

/**
 * Defines a GitHub mention of a user in a message's text.
 *
 * A handle followed by `/` is left out: a team handle such as `@org/team` and a scoped package name
 * such as `@ui/base` both take that form, and neither names a user.
 */
export const MentionPattern = /(?<![\w@])@[\w-]+(?![\w-]*\/)/gu;

/**
 * Defines a Markdown code span in a message's text.
 *
 * GitHub does not read a handle quoted in a code span as a mention.
 */
export const InlineCodePattern = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/gu;

/**
 * Defines the roles a feedback message takes when the items still awaiting a reply are resolved.
 */
export const FeedbackReplyRole = Object.freeze({
  Awaitable: 'awaitable',
  Response: 'response',
} as const);

export type FeedbackReplyRole = (typeof FeedbackReplyRole)[keyof typeof FeedbackReplyRole];

/**
 * Defines the rank a note takes, below the rank of every severity.
 */
export const NoteRank = -1;

/**
 * Defines the severity at which an unrefuted finding is called out.
 */
export const BlockingSeverity = 'blocking';

/**
 * Defines the line that marks an unrefuted blocking finding in its comment.
 */
export const UnrefutedBlockingLine = '_This blocking finding was not refuted._';

/**
 * Defines the text each verdict appends to a finding's or a question's label.
 *
 * A refuted finding still posts, because a review posts every finding it formed, so its label says
 * it was refuted.
 */
export const VerdictLabelSuffixes = {
  [FeedbackVerdict.Confirmed]: '',
  [FeedbackVerdict.Contested]: '',
  [FeedbackVerdict.Latent]: '',
  [FeedbackVerdict.Refuted]: ' (refuted)',
  [FeedbackVerdict.Unrefuted]: '',
} as const satisfies Record<FeedbackVerdict, string>;

export const ParagraphSeparator = '\n\n';

/**
 * Defines the fewest backticks a Markdown code fence has.
 */
export const MinimumFenceLength = 3;

/**
 * Defines the info string a fence opens with to be an applicable suggestion.
 *
 * GitHub turns a fenced block into an applicable suggestion only when its fence opens with this
 * info string.
 */
export const SuggestionInfoString = 'suggestion';

/**
 * Defines the info string of a fence that holds proposed code as plain code.
 *
 * GitHub applies a `suggestion` fence to the lines its comment is anchored to, and a file-level
 * comment is anchored to none, so a proposal posted as a file-level comment takes a plain fence.
 */
export const PlainCodeInfoString = '';

/**
 * Defines the text that ends each line of a review body.
 */
export const ReviewBodyLineBreak = '\n';

/**
 * Defines the line that opens a table in a review body.
 */
export const ReviewBodyTableOpening = '<table>';

/**
 * Defines the line that closes a table in a review body.
 */
export const ReviewBodyTableClosing = '</table>';

/**
 * Defines the headings a review body places above its tables.
 */
export const ReviewBodyTableHeadings = new Set(Object.values(FeedbackRenderingHeadings));

/**
 * Defines the attribute that makes a detailed item's id cell span the item's two rows.
 */
export const ReviewBodyRowspanAttribute = 'rowspan="2"';

export const ReviewBodyIdCellPattern = new RegExp(
  `^<tr>((<td(?: ${ReviewBodyRowspanAttribute})?(?: nowrap)?>)` +
    `(?:<a href="[^"]*">)?([^<]+)(?:${escapeRegExp(ReviewBodyQuestionableMark)})?(?:</a>)?</td>)`,
  'u',
);

/**
 * Defines the labels that open the lines of a review's lead section listing item ids.
 */
export const LeadSectionLabels = Object.values(FeedbackRelationsToLead).flatMap(({ label }) =>
  label === null ? [] : [label],
);

/**
 * Defines where a finding posts: in the review's body, as a comment on a whole file, or as a
 * comment on a line.
 *
 * GitHub accepts a review thread on a file with no line, but rejects a whole review where any line
 * comment targets a line outside the diff. A finding on a changed file whose line is not in the
 * diff therefore posts on its file rather than in the body.
 */
export const FeedbackPlacement = Object.freeze({
  Body: 'body',
  File: 'file',
  Line: 'line',
} as const);

export type FeedbackPlacement = (typeof FeedbackPlacement)[keyof typeof FeedbackPlacement];

/**
 * Defines the text that breaks a line inside a cell of a review body's table.
 */
export const ReviewBodyCellLineBreak = '<br>';

/**
 * Defines the detail row of an Other feedback table, the item's place and its summary.
 *
 * GitHub renders no Markdown inside an HTML table cell, so the place is a `code` element rather
 * than a code span.
 */
export const ReviewBodyDetailCellPattern = new RegExp(
  '^<tr><td colspan="\\d+"><code>(?<place>[^<]*)</code>' +
    `${ReviewBodyCellLineBreak}(?<summary>.*?)` +
    `(?:${escapeRegExp(`${ReviewBodyCellLineBreak}<strong>${QuestionableLabel}:</strong> `)}.*)?` +
    '</td></tr>$',
  'u',
);

/**
 * Defines a `code` element inside a cell of a review body's table.
 */
export const ReviewBodyCellCodePattern = /<code>(.*?)<\/code>/gu;

/**
 * Defines the HTML entities a cell of a review body's table escapes, each paired with the character
 * it stands for, in the order they are unescaped.
 *
 * The order is load-bearing: `&amp;` unescapes last, since unescaping it first turns an escaped
 * `&lt;` into a literal `<`.
 */
export const ReviewBodyCellEntities = [
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&amp;', '&'],
] as const satisfies readonly (readonly [string, string])[];

/**
 * Defines an item's place that names a line of its file.
 */
export const PlaceLinePattern = /^(?<path>.+):(?<line>\d+)$/u;

/**
 * Defines the text between a review's item id and a row's own id in the item id of a review row.
 */
export const ReviewRowIdSeparator = ':';

/**
 * Defines the text that opens the item id of a review's body or of one of its rows.
 *
 * GitHub numbers reviews and conversation comments in separate sequences, so a bare id can name one
 * of each.
 */
export const ReviewItemIdPrefix = 'review:';

/**
 * Defines the text that opens the item id of a conversation comment.
 *
 * GitHub numbers reviews and conversation comments in separate sequences, so a bare id can name one
 * of each.
 */
export const CommentItemIdPrefix = 'comment:';

/**
 * Defines the text that opens the token naming the comment a thread item's reply is posted to.
 */
export const ReplyToPrefix = 'reply-to=';

/**
 * Defines the sources a piece of feedback can come from.
 */
export const FeedbackOrigin = Object.freeze({
  OwnNotes: 'own-notes',
  PeerReview: 'peer-review',
  /**
   * Feedback the viewer left on the viewer's own pull request.
   *
   * On another author's pull request, that author answers a thread the viewer opens, so such a
   * thread is not a self-review.
   */
  SelfReview: 'self-review',
} as const);

export type FeedbackOrigin = (typeof FeedbackOrigin)[keyof typeof FeedbackOrigin];

/**
 * Defines the ways a submitted review's feedback can be placed among a pull request's items.
 */
export const ReviewPlacementKind = Object.freeze({
  Body: 'body',
  None: 'none',
  Rows: 'rows',
} as const);

export type ReviewPlacementKind = (typeof ReviewPlacementKind)[keyof typeof ReviewPlacementKind];

/**
 * Defines what a review thread is anchored to, spelled as GitHub spells a thread's `subjectType`.
 *
 * A file-level thread has no line by design, and an outdated line thread has lost its line, so the
 * subject is what tells the two apart.
 */
export const FeedbackThreadSubject = Object.freeze({
  File: 'FILE',
  Line: 'LINE',
} as const);

export type FeedbackThreadSubject =
  (typeof FeedbackThreadSubject)[keyof typeof FeedbackThreadSubject];

/**
 * Defines the run of emphasis markers that may open a comment ahead of its badge.
 */
export const BadgeLeadingEmphasisPattern = /^[*_]+/u;

/**
 * Defines the boundary that keeps an item id named in a text from starting inside a longer word.
 */
export const ItemIdLeadingBoundary = '(?<![\\w-])';

/**
 * Defines the boundary that keeps an item id named in a text from ending inside a longer word.
 */
export const ItemIdTrailingBoundary = '(?![\\w-])';

/**
 * Builds the pattern that finds an item id named in a text as a word of its own.
 */
export const itemIdPatternOf = (id: string): RegExp =>
  new RegExp(`${ItemIdLeadingBoundary}${escapeRegExp(id)}${ItemIdTrailingBoundary}`, 'u');

/**
 * Defines the indent that sets an item's line beneath its group's header in the lines of the
 * noticed feedback.
 */
export const NoticedItemIndent = '  ';

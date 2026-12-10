/**
 * Defines the length a review renders in, which never changes which items it holds.
 */
export const FeedbackRenderingVerbosity = Object.freeze({
  Brief: 'brief',
  Full: 'full',
} as const);

export type FeedbackRenderingVerbosity =
  (typeof FeedbackRenderingVerbosity)[keyof typeof FeedbackRenderingVerbosity];

/**
 * Defines which summary a review renders, the first review's or a re-review's.
 */
export const FeedbackReviewTemplate = Object.freeze({
  FirstReview: 'first',
  ReReview: 're-review',
} as const);

export type FeedbackReviewTemplate =
  (typeof FeedbackReviewTemplate)[keyof typeof FeedbackReviewTemplate];

/**
 * Defines the state in which a re-review table shows an item as addressed.
 */
export const FeedbackAddressedState = Object.freeze({
  Declined: 'declined',
  Deferred: 'deferred-with-issue',
  Fixed: 'fixed',
  None: 'none',
} as const);

export type FeedbackAddressedState =
  (typeof FeedbackAddressedState)[keyof typeof FeedbackAddressedState];

/**
 * Defines the cell wording a re-review table shows for each {@link FeedbackAddressedState} state.
 */
export const AddressedWordings = {
  [FeedbackAddressedState.Declined]: 'declined',
  [FeedbackAddressedState.Deferred]: 'deferred with issue',
  [FeedbackAddressedState.Fixed]: 'fixed',
  [FeedbackAddressedState.None]: '-',
} as const satisfies Record<FeedbackAddressedState, string>;

export const FeedbackRenderingColumns = Object.freeze({
  Addressed: 'Addressed',
  Affects: 'Affects',
  Impact: 'Impact',
  Item: 'Item',
  Likelihood: 'Likelihood',
  New: 'New',
  Replied: 'Replied',
  Severity: 'Severity',
  Source: 'Source',
  Type: 'Type',
} as const);

/**
 * Defines a column of a review's feedback table.
 */
export type FeedbackRenderingColumn =
  (typeof FeedbackRenderingColumns)[keyof typeof FeedbackRenderingColumns];

/**
 * Defines the attributes each column's table cell opens with: a single-line column keeps its text
 * on one line, and the Type column wraps.
 *
 * GitHub strips `style="white-space"` and `<nobr>` but keeps `nowrap` on `td` and `th`, and a
 * `<br>` still breaks the line inside a `nowrap` cell.
 */
export const FeedbackRenderingCellAttributes = {
  [FeedbackRenderingColumns.Addressed]: ' nowrap',
  [FeedbackRenderingColumns.Affects]: ' nowrap',
  [FeedbackRenderingColumns.Impact]: ' nowrap',
  [FeedbackRenderingColumns.Item]: ' nowrap',
  [FeedbackRenderingColumns.Likelihood]: ' nowrap',
  [FeedbackRenderingColumns.New]: ' nowrap',
  [FeedbackRenderingColumns.Replied]: ' nowrap',
  [FeedbackRenderingColumns.Severity]: ' nowrap',
  [FeedbackRenderingColumns.Source]: ' nowrap',
  [FeedbackRenderingColumns.Type]: '',
} as const satisfies Record<FeedbackRenderingColumn, string>;

export const FeedbackRenderingHeadings = Object.freeze({
  Inline: '### Inline comments',
  Other: '### Other feedback',
} as const);

export const FeedbackRenderingSeparator = ' · ';

/**
 * Defines the sentence a review body carries when the review raises no items.
 */
export const FeedbackRenderingNoFindings = 'This review found nothing to raise.';

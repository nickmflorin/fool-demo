/**
 * Defines the kinds of post a pull request can carry a repeat of.
 */
export const DuplicatePostKind = Object.freeze({
  BodyRow: 'body-row',
  ConversationComment: 'conversation-comment',
  InlineComment: 'inline-comment',
  Reply: 'reply',
  Review: 'review',
} as const);

export type DuplicatePostKind = (typeof DuplicatePostKind)[keyof typeof DuplicatePostKind];

/**
 * Defines how a repeated post is repaired: deleted, removed from a review body, or rewritten to a
 * pointer at the copy kept.
 */
export const DuplicatePostRepair = Object.freeze({
  Delete: 'delete',
  EditBody: 'edit-body',
  Rewrite: 'rewrite',
} as const);

export type DuplicatePostRepair = (typeof DuplicatePostRepair)[keyof typeof DuplicatePostRepair];

/**
 * Defines the words that open and close the pointer a rewritten duplicate holds in place of its
 * text.
 */
export const DuplicatePostPointer = Object.freeze({
  Prefix: 'Duplicate of ',
  Suffix: '; see that copy.',
} as const);

/**
 * Defines where a repeated body row was found: in the review body's own text or in the ledger.
 */
export const DuplicatePostBodyRowSource = Object.freeze({
  Body: 'body',
  Ledger: 'ledger',
} as const);

export type DuplicatePostBodyRowSource =
  (typeof DuplicatePostBodyRowSource)[keyof typeof DuplicatePostBodyRowSource];

/**
 * Defines the repair each kind of repeated post takes by default.
 *
 * A repeated submitted review is rewritten rather than deleted, because GitHub deletes no submitted
 * review.
 */
export const DuplicatePostRepairs = Object.freeze({
  [DuplicatePostKind.BodyRow]: DuplicatePostRepair.EditBody,
  [DuplicatePostKind.ConversationComment]: DuplicatePostRepair.Delete,
  [DuplicatePostKind.InlineComment]: DuplicatePostRepair.Delete,
  [DuplicatePostKind.Reply]: DuplicatePostRepair.Delete,
  [DuplicatePostKind.Review]: DuplicatePostRepair.Rewrite,
} as const satisfies Record<DuplicatePostKind, DuplicatePostRepair>);

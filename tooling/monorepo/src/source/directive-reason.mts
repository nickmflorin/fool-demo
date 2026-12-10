/**
 * Defines the directives whose reason a rewording may change without changing what the directive
 * does.
 *
 * `eslint-disable-line` is left out because what it disables depends on the line it trails, and a
 * `@ts-` directive qualifies only as a `//` comment, because a block comment's line count changes
 * which line TypeScript applies it to.
 */
const ReasonedDirective =
  /^(?:\/\/\s*@ts-(?:expect-error|ignore|nocheck)|\/(?:\/|\*\*?)\s*(?:eslint-(?:disable(?:-next-line)?|enable)|(?:istanbul|c8|v8)\s+ignore))(?![\w-])/;

/**
 * Defines what divides a directive comment from the reason written after it.
 */
export const ReasonSeparator = ' -- ';

/**
 * Returns the part of a reasoned directive comment before its reason, or null where the comment is
 * not such a directive or carries no reason.
 *
 * A reason holding `@` yields null, because a bundler reads a `-- @preserve` tail as an instruction
 * rather than as a reason.
 */
export const directiveHeadOf = (comment: string): null | string => {
  const end = comment.indexOf(ReasonSeparator);
  return !ReasonedDirective.test(comment) || end === -1 || comment.slice(end).includes('@')
    ? null
    : comment.slice(0, end);
};

/**
 * Reports whether an edit of a directive comment changes its reason alone, leaving the directive
 * and the comment's form as they were.
 */
export const isReasonReword = (comment: string, edited: string): boolean => {
  const head = directiveHeadOf(comment);
  return (
    head !== null &&
    head === directiveHeadOf(edited) &&
    (comment.startsWith('//') || (comment.endsWith('*/') && edited.endsWith('*/')))
  );
};

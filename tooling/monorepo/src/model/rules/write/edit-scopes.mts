import type { SourceEdit } from '../../../source/edit-kinds.mts';
import type { ILibraryRule } from '../types.mts';

import { DirectiveReasonRules, RuleScope } from '../../../config/rules.mts';
import { TextKind } from '../../../source/edit-kinds.mts';

type ProseTextKind = Exclude<TextKind, typeof TextKind.Code>;

const ScopesOfKind = {
  [TextKind.Comment]: [RuleScope.Comment],
  [TextKind.Directive]: [RuleScope.Comment],
  [TextKind.Jsdoc]: [RuleScope.Jsdoc],
  [TextKind.String]: [RuleScope.String],
} as const satisfies Record<ProseTextKind, readonly RuleScope[]>;

/**
 * Maps the kinds of text an edit changes to the rule scopes they fall under, or returns null where
 * the edit changes code.
 */
export const ruleScopesOf = (edit: SourceEdit): null | readonly RuleScope[] => {
  const prose = edit.kinds.filter((kind): kind is ProseTextKind => kind !== TextKind.Code);
  return prose.length < edit.kinds.length ? null : prose.flatMap(kind => ScopesOfKind[kind]);
};

/**
 * Reports whether a rule holds an edit: every rule holds an edit that changes code, and otherwise a
 * rule holds it where its scopes overlap those {@link ruleScopesOf} maps the edit to, or where the
 * edit changes a directive and the rule is one of {@link DirectiveReasonRules}.
 */
export const editHolds = (
  edit: SourceEdit,
  entry: Pick<ILibraryRule, 'scopesOverlap' | 'stem'>,
): boolean => {
  const scopes = ruleScopesOf(edit);
  return (
    scopes === null ||
    entry.scopesOverlap(scopes) ||
    (edit.kinds.includes(TextKind.Directive) &&
      DirectiveReasonRules.some(stem => stem === entry.stem))
  );
};

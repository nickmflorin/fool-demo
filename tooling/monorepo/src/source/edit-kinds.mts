import ts from 'typescript';
import { field, stringField } from '@tooling/lib/claude-hooks';

import type { AnchoredText } from './rewording.mts';
import type { SourceComment, SourceToken } from './tokens.mts';

import { isJsxPath, isScriptPath, isStylesheetPath } from '../config/extensions.mts';

import { changedSpanOf } from './changes.mts';
import { directiveHeadOf, isReasonReword, ReasonSeparator } from './directive-reason.mts';
import { isMildRewording, pairedCommentsOf } from './rewording.mts';
import { sourceFileOf } from './statements.mts';
import { scanStylesheet } from './stylesheet.mts';
import { SourceTokens } from './tokens.mts';

/**
 * Defines the kinds of text an edit can change, with a directive whose reason alone changes as a
 * kind apart from a comment.
 */
export const TextKind = Object.freeze({
  Code: 'code',
  Comment: 'comment',
  Directive: 'directive',
  Jsdoc: 'jsdoc',
  String: 'string',
} as const);

export type TextKind = (typeof TextKind)[keyof typeof TextKind];

/**
 * Answers whether a path names a file whose comments the comment diff reads, which is a script or a
 * stylesheet.
 *
 * For any other path {@link SourceEdit.addsProse} answers false whatever the write added, so a
 * caller tests the path before reading that answer as "no prose added".
 */
export const isProseScannedPath = (repoPath: string): boolean =>
  isScriptPath(repoPath) || isStylesheetPath(repoPath);

const StyleDirective = /^\/[*/]!?\s*(?:stylelint|prettier-ignore|cspell)/;

/**
 * Defines a comment that is an instruction to a tool rather than prose, which an edit changes as it
 * would change code.
 */
const DirectiveComment =
  /^(?:\/\/\/|\/[*/]\*?\s*(?:eslint|global\s|@ts-|istanbul|c8\s|v8\s|prettier-ignore|cspell|@jsx|@vitest-environment|@vite-ignore|[#@]__PURE__))/;

const StringKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.StringLiteral,
]);

const ValuePrecursors: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.EqualsGreaterThanToken,
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.ReturnKeyword,
]);

const ValueFollowers: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.CloseBraceToken,
  ts.SyntaxKind.CloseParenToken,
  ts.SyntaxKind.CommaToken,
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.SemicolonToken,
]);

const ObjectBracePrecursors: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.OpenBracketToken,
  ts.SyntaxKind.OpenParenToken,
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.QuestionQuestionToken,
  ts.SyntaxKind.QuestionToken,
  ts.SyntaxKind.ReturnKeyword,
]);

const JsxValueFollowers: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.Identifier,
]);

const CalleeKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.CloseBracketToken,
  ts.SyntaxKind.CloseParenToken,
  ts.SyntaxKind.Identifier,
]);

const StatementBoundaries: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.CloseBraceToken,
  ts.SyntaxKind.DeclareKeyword,
  ts.SyntaxKind.ExportKeyword,
  ts.SyntaxKind.OpenBraceToken,
  ts.SyntaxKind.SemicolonToken,
]);

const CommentLineIndent = /^\s*\*?\s*/;

interface SourceOptions {
  readonly path: string;
}

type CommentKind = 'block' | 'jsdoc' | 'line';

interface AnchorOptions {
  readonly file: ts.SourceFile;
}

interface PositionOptions extends AnchorOptions {
  readonly start: number;
}

interface AnchorStep {
  readonly index?: number;
  readonly next?: ts.Node;
}

interface ScriptSide {
  readonly comments: readonly AnchoredText[];
  readonly identifiers: ReadonlySet<string>;
}

interface EditContext {
  readonly path: string;
  readonly text: string | undefined;
}

interface SourceText {
  readonly path: string;
  readonly text: string;
}

interface CommentKindOptions {
  readonly edited: string;
  readonly path: string;
}

interface SourceEditOptions {
  readonly before?: string;
}

interface MatchOptions {
  readonly fragment: string;
  readonly isAll: boolean;
}

interface SpliceOptions {
  readonly length: number;
  readonly replacement: string;
}

/**
 * Defines a script's whole text on either side of a write.
 */
export interface ScriptTexts {
  /**
   * The text the write leaves.
   */
  readonly after: string;
  /**
   * The text on disk before the write, empty where the write creates the file.
   */
  readonly before: string;
}

/**
 * Defines a comment found in a fragment by its text and the index of the code token it sits in
 * front of, so a block moved to another declaration reads as changed.
 */
interface AnchoredComment {
  readonly anchor: number;
  readonly text: string;
}

interface CommentSide {
  readonly comments: readonly AnchoredComment[];
}

interface TypeContext {
  readonly depth: number;
  readonly kind: ts.SyntaxKind;
}

interface TextStringOptions {
  readonly isJsx: boolean;
  readonly prefix: readonly SourceToken[];
}

interface CodeUnit {
  readonly index: number;
  readonly isText: boolean;
  readonly kind: ts.SyntaxKind;
  readonly lineBreak: boolean;
  readonly text: string;
}

interface StringChangeOptions extends TextStringOptions {
  readonly after: SourceTokens;
  readonly before: SourceTokens;
}

/**
 * Classifies an `Edit` or a `MultiEdit` of a script or a stylesheet by the kinds of text it
 * changes, read from the {@link SourceTokens} of each side rather than from the characters.
 *
 * A `replace_all` edit is judged against the file's text alone, because its fragment cannot show
 * where each match sits, and reading the fragment alone would pass a change to a string literal as
 * a comment's.
 */
export class SourceEdit {
  private readonly changed: null | readonly TextKind[];

  private constructor(changed: null | readonly TextKind[]) {
    this.changed = changed;
  }

  /**
   * The kinds of text the edit changes, empty where it only reorders imports or whitespace, and
   * `[TextKind.Code]` alone where it changes code.
   */
  public get kinds(): readonly TextKind[] {
    return this.changed ?? [TextKind.Code];
  }

  private static anchorOf(comment: SourceComment, { file }: AnchorOptions): string {
    const path: number[] = [];
    let node: ts.Node | undefined = file;
    while (node !== undefined) {
      const step = SourceEdit.anchorStepOf(node, { file, start: comment.start });
      if (step.index !== undefined) {
        path.push(step.index);
      }
      node = step.next;
    }
    return `${path.join('.')}${comment.trailing ? ':trailing' : ''}`;
  }

  private static anchorStepOf(node: ts.Node, { file, start }: PositionOptions): AnchorStep {
    const ended: ts.NodeArray<ts.Node>[] = [];

    const step = ts.forEachChild<AnchorStep>(
      node,
      child =>
        child.kind > ts.SyntaxKind.LastToken && child.pos <= start && start < child.end
          ? { next: child }
          : undefined,
      children => {
        if (children.end <= start) {
          ended.push(children);
          return undefined;
        }
        if (start < children.pos) {
          return undefined;
        }
        const element = children.find(child => child.pos <= start && start < child.end);
        if (element === undefined) {
          return { index: children.filter(child => child.end <= start).length };
        }
        const index = children.indexOf(element);
        return start >= element.getStart(file) ? { index, next: element } : { index };
      },
    );
    return step ?? { index: ended.at(-1)?.length };
  }

  /**
   * Applies an edit to the text, or returns undefined where the edit cannot be applied.
   *
   * A `replace_all` edit replaces every occurrence, as the Edit tool applies it, so each later edit
   * of a `MultiEdit` is classified against the text the earlier ones leave.
   */
  private static appliedTo(text: string, edit: unknown): string | undefined {
    const old = stringField(edit, 'old_string');
    const replacement = stringField(edit, 'new_string');

    const starts =
      old === undefined
        ? null
        : SourceEdit.matchesOf(text, { fragment: old, isAll: field(edit, 'replace_all') === true });

    if (old === undefined || replacement === undefined || starts === null) {
      return undefined;
    }
    return SourceEdit.spliced(text, starts, { length: old.length, replacement });
  }

  private static closesContext(token: SourceToken, depth: number, context: TypeContext): boolean {
    const end =
      context.kind === ts.SyntaxKind.TypeKeyword
        ? ts.SyntaxKind.SemicolonToken
        : ts.SyntaxKind.CloseBraceToken;
    return depth < context.depth || (token.kind === end && depth === context.depth);
  }

  private static commentKindOf(comment: string): CommentKind {
    if (comment.startsWith('//')) {
      return 'line';
    }
    return SourceEdit.isJsdoc(comment) ? 'jsdoc' : 'block';
  }

  private static commentScopesOf(
    before: CommentSide,
    after: CommentSide,
    path: string,
  ): null | TextKind[] {
    const changed = [
      ...SourceEdit.unmatched(before.comments, after.comments),
      ...SourceEdit.unmatched(after.comments, before.comments),
    ];

    if (changed.some(comment => SourceEdit.isDirective(comment, path))) {
      return null;
    }
    return [
      ...(changed.some(comment => SourceEdit.isJsdoc(comment)) ? [TextKind.Jsdoc] : []),
      ...(changed.some(comment => !SourceEdit.isJsdoc(comment)) ? [TextKind.Comment] : []),
    ];
  }

  private static commentTokensOf(text: string, { path }: SourceOptions): readonly SourceComment[] {
    return SourceTokens.ofFile(sourceFileOf(text, path)).comments;
  }

  private static countsOf(comments: readonly string[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const comment of comments) {
      counts.set(comment, (counts.get(comment) ?? 0) + 1);
    }
    return counts;
  }

  private static editedScopeOf(comment: string, options: CommentKindOptions): null | TextKind {
    if (DirectiveComment.test(comment)) {
      return SourceEdit.isSameCommentShape(comment, options) &&
        isReasonReword(comment, options.edited)
        ? TextKind.Directive
        : TextKind.Code;
    }
    if (!SourceEdit.isSameCommentKind(comment, options)) {
      return null;
    }
    return SourceEdit.isJsdoc(comment) ? TextKind.Jsdoc : TextKind.Comment;
  }

  /**
   * Returns the kinds of the comments an edit falls inside, a directive whose reason alone it
   * rewords counting as a directive, or null where an occurrence of its fragment sits outside a
   * comment or leaves its comment a different kind.
   *
   * The changed part of each occurrence, the old and new fragments with their shared prefix and
   * suffix trimmed, is what must sit inside one comment, because an Edit's fragment carries
   * unchanged context such as the indentation before `/**`. The comment is read from the whole
   * file because the TypeScript scanner, given a fragment from the middle of one, reads its prose
   * as code.
   */
  private static enclosingScopesOf(edit: unknown, { path, text }: SourceText): null | TextKind[] {
    const old = stringField(edit, 'old_string');
    const replacement = stringField(edit, 'new_string');
    const isAll = field(edit, 'replace_all') === true;
    const starts = old === undefined ? null : SourceEdit.matchesOf(text, { fragment: old, isAll });
    if (!isScriptPath(path) || old === undefined || replacement === undefined || starts === null) {
      return null;
    }
    const span = changedSpanOf(old, replacement);
    const removed = old.slice(span.start, span.beforeEnd);
    const inserted = replacement.slice(span.start, span.end);
    const tokens = SourceEdit.commentTokensOf(text, { path });
    const enclosing = new Map<SourceComment, number[]>();
    for (const start of starts) {
      const changeStart = start + span.start;
      const comment = tokens.find(
        token =>
          (token.start < changeStart || (isAll && token.start === changeStart)) &&
          changeStart + removed.length <= token.end,
      );

      if (comment === undefined) {
        return null;
      }
      enclosing.set(comment, [...(enclosing.get(comment) ?? []), changeStart - comment.start]);
    }

    const scopes = [...enclosing].map(([comment, offsets]) => {
      const edited = SourceEdit.spliced(comment.text, offsets, {
        length: removed.length,
        replacement: inserted,
      });
      return SourceEdit.editedScopeOf(comment.text, { edited, path });
    });

    const read = scopes.filter(
      (scope): scope is NonNullable<(typeof scopes)[number]> => scope !== null,
    );
    return read.length === scopes.length ? [...new Set(read)] : null;
  }

  /**
   * Returns the kinds of text an edit's fragment changes, or null where it changes code.
   *
   * A change to a directive's reason alone is judged over the whole file before and after the edit,
   * since a fragment read alone can take string or JSX text for a comment.
   */
  private static fragmentScopesOf(edit: unknown, { path, text }: EditContext): null | TextKind[] {
    const old = stringField(edit, 'old_string');
    const replacement = stringField(edit, 'new_string');
    if (old === undefined || replacement === undefined || old === replacement) {
      return null;
    }
    const before = isScriptPath(path) ? SourceTokens.ofFragment(old, path) : null;
    const after = isScriptPath(path) ? SourceTokens.ofFragment(replacement, path) : null;
    if (before === null || after === null) {
      return null;
    }
    const edited = text === undefined ? undefined : SourceEdit.appliedTo(text, edit);
    if (
      text !== undefined &&
      edited !== undefined &&
      SourceEdit.reasonsBlankedIn(text, SourceEdit.commentTokensOf(text, { path })) ===
        SourceEdit.reasonsBlankedIn(edited, SourceEdit.commentTokensOf(edited, { path }))
    ) {
      return [TextKind.Directive];
    }
    const comments = SourceEdit.commentScopesOf(before, after, path);
    if (comments === null) {
      return null;
    }
    const isSameCode = SourceEdit.isStringChange({
      after,
      before,
      isJsx: isJsxPath(path),
      prefix: text === undefined ? [] : SourceEdit.prefixTokensOf(old, { path, text }),
    });
    if (isSameCode) {
      const isStringChanged =
        before.code.length !== after.code.length ||
        before.code.some((token, index) => token.text !== after.code[index].text);
      return isStringChanged ? [...comments, TextKind.String] : comments;
    }
    return SourceEdit.isImportReorder(before.code, after.code) ? comments : null;
  }

  /**
   * Returns each import statement a run of code tokens is made of, or null where any token sits
   * outside one or one imports a module for its side effects alone, since moving such an import
   * moves when its module runs.
   */
  private static importsOf(code: readonly SourceToken[]): null | string[] {
    const statements: string[] = [];
    let current: null | SourceToken[] = null;
    for (const token of code) {
      if (current === null && token.kind !== ts.SyntaxKind.ImportKeyword) {
        return null;
      }
      if (current?.length === 1 && StringKinds.has(token.kind)) {
        return null;
      }
      current = [...(current ?? []), token];
      if (token.kind === ts.SyntaxKind.SemicolonToken) {
        statements.push(current.map(part => part.text).join(' '));
        current = null;
      }
    }
    return current === null ? statements : null;
  }

  private static isDirective(comment: string, path: string): boolean {
    return isStylesheetPath(path) ? StyleDirective.test(comment) : DirectiveComment.test(comment);
  }

  private static isImportReorder(
    before: readonly SourceToken[],
    after: readonly SourceToken[],
  ): boolean {
    const was = SourceEdit.importsOf(before);
    const is = SourceEdit.importsOf(after);
    return (
      was !== null &&
      is !== null &&
      was.length === is.length &&
      was.toSorted().every((statement, index) => statement === is.toSorted()[index])
    );
  }

  private static isJsdoc(comment: string): boolean {
    return (comment.startsWith('/**') && comment !== '/**/') || comment.startsWith('///');
  }

  private static isSameCommentKind(comment: string, { edited, path }: CommentKindOptions): boolean {
    return (
      SourceEdit.isSameCommentShape(comment, { edited, path }) &&
      !DirectiveComment.test(comment) &&
      !DirectiveComment.test(edited)
    );
  }

  private static isSameCommentShape(
    comment: string,
    { edited, path }: CommentKindOptions,
  ): boolean {
    const tokens = SourceEdit.commentTokensOf(edited, { path });
    const isLine = comment.startsWith('//');
    return (
      tokens.length === 1 &&
      tokens[0].start === 0 &&
      tokens[0].end === edited.length &&
      edited.startsWith('//') === isLine &&
      (isLine || (edited.length >= 4 && edited.endsWith('*/'))) &&
      SourceEdit.isJsdoc(edited) === SourceEdit.isJsdoc(comment)
    );
  }

  private static isStringChange({ after, before, isJsx, prefix }: StringChangeOptions): boolean {
    const was = SourceEdit.unitsOf(before.code, { isJsx, prefix });
    const is = SourceEdit.unitsOf(after.code, { isJsx, prefix });
    return (
      was.length === is.length &&
      was.every((unit, position) => {
        const other = is[position];
        const isBreakKept =
          unit.lineBreak === other.lineBreak || !before.isLineSensitive(unit.index);
        return (
          unit.kind === other.kind &&
          (unit.text === other.text || (unit.isText && other.isText)) &&
          isBreakKept
        );
      })
    );
  }

  /**
   * Finds where an edit's fragment starts in the text, or returns null where the fragment is empty
   * or does not match as the edit requires.
   *
   * The Edit tool accepts a repeated `old_string` only under `replace_all`, so a plain edit still
   * needs one unique match while a `replace_all` edit takes every occurrence. Occurrences are found
   * without overlapping, as `String.prototype.replaceAll` finds them.
   */
  private static matchesOf(text: string, { fragment, isAll }: MatchOptions): null | number[] {
    if (!isAll) {
      const index = SourceEdit.uniqueIndexOf(text, fragment);
      return index === null ? null : [index];
    }
    const starts: number[] = [];
    for (
      let index = fragment === '' ? -1 : text.indexOf(fragment);
      index !== -1;
      index = text.indexOf(fragment, index + fragment.length)
    ) {
      starts.push(index);
    }
    return starts.length === 0 ? null : starts;
  }

  private static normalized(comment: string): string {
    return comment
      .split('\n')
      .map(line => line.replace(CommentLineIndent, '').trimEnd())
      .join('\n');
  }

  private static opensCall(code: readonly SourceToken[], index: number): boolean {
    const previous = index > 0 ? code[index - 1] : undefined;
    const beforePrevious = index > 1 ? code[index - 2] : undefined;
    return (
      previous !== undefined &&
      CalleeKinds.has(previous.kind) &&
      previous.text !== 'require' &&
      beforePrevious?.kind !== ts.SyntaxKind.AtToken
    );
  }

  private static opensObject(
    previous: SourceToken | undefined,
    enclosingObjects: readonly boolean[],
  ): boolean {
    return (
      previous !== undefined &&
      (ObjectBracePrecursors.has(previous.kind) ||
        (enclosingObjects.at(-1) === true && previous.kind === ts.SyntaxKind.ColonToken))
    );
  }

  private static prefixTokensOf(fragment: string, { path, text }: SourceText): SourceToken[] {
    const start = SourceEdit.uniqueIndexOf(text, fragment);
    if (start === null) {
      return [];
    }
    const { code } = SourceTokens.ofFile(sourceFileOf(text, path));
    return code.some(token => token.start < start && start < token.end)
      ? []
      : code.filter(token => token.end <= start);
  }

  private static proseCommentsOf(text: string, options: SourceOptions): string[] {
    const comments = isStylesheetPath(options.path)
      ? (scanStylesheet(text, options)?.comments ?? [])
      : SourceEdit.commentTokensOf(text, options);
    return comments
      .map(comment => comment.text)
      .filter(comment => !SourceEdit.isDirective(comment, options.path))
      .map(comment => SourceEdit.normalized(comment));
  }

  private static reasonsBlankedIn(fragment: string, comments: readonly SourceComment[]): string {
    return comments.reduceRight((blanked, { start, text }) => {
      const head = directiveHeadOf(text);
      return head === null
        ? blanked
        : SourceEdit.spliced(blanked, [start], {
            length: text.length,
            replacement: `${head}${ReasonSeparator}${text.startsWith('//') ? '' : '*/'}`,
          });
    }, fragment);
  }

  private static scopesOf(edit: unknown, { path, text }: EditContext): null | TextKind[] {
    const isUnchanged = stringField(edit, 'old_string') === stringField(edit, 'new_string');
    if (isStylesheetPath(path)) {
      return isUnchanged ? null : SourceEdit.stylesheetScopesOf(edit, { path, text });
    }

    const enclosing =
      text === undefined || isUnchanged ? null : SourceEdit.enclosingScopesOf(edit, { path, text });

    if (enclosing?.includes(TextKind.Code) === true) {
      return null;
    }
    if (field(edit, 'replace_all') === true) {
      return enclosing;
    }
    return enclosing ?? SourceEdit.fragmentScopesOf(edit, { path, text });
  }

  private static scriptSideOf(text: string, { path }: SourceOptions): ScriptSide {
    const file = sourceFileOf(text, path);
    const tokens = SourceTokens.ofFile(file);
    return {
      comments: tokens.comments.map(comment => ({
        anchor: SourceEdit.anchorOf(comment, { file }),
        text: SourceEdit.normalized(comment.text),
      })),
      identifiers: tokens.identifiers,
    };
  }

  /**
   * Replaces the run of the given length at each start with the replacement.
   *
   * The cuts are made at known positions rather than through `String.prototype.replaceAll`, which
   * reads `$&`, `$1` and the like in a replacement string as patterns.
   */
  private static spliced(
    text: string,
    starts: readonly number[],
    { length, replacement }: SpliceOptions,
  ): string {
    return starts.reduceRight(
      (result, start) => result.slice(0, start) + replacement + result.slice(start + length),
      text,
    );
  }

  private static stylesheetScopesOf(edit: unknown, { path, text }: EditContext): null | TextKind[] {
    const edited = text === undefined ? undefined : SourceEdit.appliedTo(text, edit);
    const before = text === undefined ? null : scanStylesheet(text, { path });
    const after = edited === undefined ? null : scanStylesheet(edited, { path });
    return before === null || before.code !== after?.code
      ? null
      : SourceEdit.commentScopesOf(before, after, path);
  }

  /**
   * Returns the indexes of the string literals in a run of code tokens that are text rather than
   * code: a value assigned, returned, concatenated or passed to a call, outside every type alias
   * and interface. Every other literal is code, since a fragment rarely holds enough of its
   * statement to show that a literal in any other position is a value.
   */
  private static textStringsOf(
    fragment: readonly SourceToken[],
    { isJsx, prefix }: TextStringOptions,
  ): ReadonlySet<number> {
    const code = [...prefix, ...fragment];
    const indexes = new Set<number>();
    const calls: boolean[] = [];
    const objects: boolean[] = [];
    let depth = 0;
    let context: null | TypeContext = null;
    code.forEach((token, index) => {
      const previous = index > 0 ? code[index - 1] : undefined;
      const next = index + 1 < code.length ? code[index + 1] : undefined;
      const opensStatement = previous === undefined || StatementBoundaries.has(previous.kind);
      depth += token.kind === ts.SyntaxKind.OpenBraceToken ? 1 : 0;
      depth -= token.kind === ts.SyntaxKind.CloseBraceToken ? 1 : 0;
      if (
        context === null &&
        opensStatement &&
        (token.kind === ts.SyntaxKind.TypeKeyword ||
          token.kind === ts.SyntaxKind.InterfaceKeyword) &&
        next?.kind === ts.SyntaxKind.Identifier
      ) {
        context = { depth, kind: token.kind };
      }
      if (StringKinds.has(token.kind) && context === null) {
        const isInCall = calls.at(-1) === true;

        const isAfterValue =
          previous !== undefined &&
          (ValuePrecursors.has(previous.kind) ||
            (isInCall &&
              (previous.kind === ts.SyntaxKind.OpenParenToken ||
                previous.kind === ts.SyntaxKind.CommaToken)) ||
            (objects.at(-1) === true && previous.kind === ts.SyntaxKind.ColonToken));

        const isBeforeEnd =
          next === undefined ||
          ValueFollowers.has(next.kind) ||
          (isJsx && JsxValueFollowers.has(next.kind));

        if (isAfterValue && isBeforeEnd && index >= prefix.length) {
          indexes.add(index - prefix.length);
        }
      }
      if (token.kind === ts.SyntaxKind.OpenParenToken) {
        calls.push(SourceEdit.opensCall(code, index));
        objects.push(false);
      } else if (token.kind === ts.SyntaxKind.OpenBracketToken) {
        calls.push(false);
        objects.push(false);
      } else if (token.kind === ts.SyntaxKind.OpenBraceToken) {
        calls.push(false);
        objects.push(SourceEdit.opensObject(previous, objects));
      } else if (
        token.kind === ts.SyntaxKind.CloseParenToken ||
        token.kind === ts.SyntaxKind.CloseBracketToken ||
        token.kind === ts.SyntaxKind.CloseBraceToken
      ) {
        calls.pop();
        objects.pop();
      }
      if (context !== null && SourceEdit.closesContext(token, depth, context)) {
        context = null;
      }
    });
    return indexes;
  }

  private static uniqueIndexOf(text: string, fragment: string): null | number {
    const index = text.indexOf(fragment);
    return fragment !== '' && index !== -1 && !text.includes(fragment, index + 1) ? index : null;
  }

  private static unitsOf(code: readonly SourceToken[], options: TextStringOptions): CodeUnit[] {
    const textStrings = SourceEdit.textStringsOf(code, options);
    return code.reduce<CodeUnit[]>((units, token, index) => {
      const isText = textStrings.has(index);
      const chain = units.at(-2);
      if (
        chain !== undefined &&
        isText &&
        textStrings.has(index - 2) &&
        code[index - 1].text === '+'
      ) {
        return [...units.slice(0, -2), { ...chain, text: `${chain.text}${token.text}` }];
      }
      return [
        ...units,
        { index, isText, kind: token.kind, lineBreak: token.lineBreak, text: token.text },
      ];
    }, []);
  }

  /**
   * Returns the texts of the comments one side holds that the other does not, each matched once by
   * its text and anchor, so a duplicated or moved comment is left unmatched.
   */
  private static unmatched(
    from: readonly AnchoredComment[],
    against: readonly AnchoredComment[],
  ): string[] {
    const remaining = [...against];
    return from.flatMap(comment => {
      const match = remaining.findIndex(
        other => other.anchor === comment.anchor && other.text === comment.text,
      );

      if (match === -1) {
        return [comment.text];
      }
      remaining.splice(match, 1);
      return [];
    });
  }

  /**
   * Reports whether a write leaves a script holding a comment or a JSDoc block that is not a
   * directive and that the script did not hold before, judged over the whole file so that a comment
   * moved, re-indented or left beside edited code is no change.
   *
   * The whole file is read rather than the edit's fragment because a fragment can open inside a
   * string, a template or a regular expression, where `//` and `/*` are not comments, and a
   * detector that falls through on such a fragment misses the prose a code-writing agent adds.
   */
  public static addsProse(path: string, texts: ScriptTexts): boolean {
    if (!isProseScannedPath(path)) {
      return false;
    }
    const known = SourceEdit.countsOf(SourceEdit.proseCommentsOf(texts.before, { path }));
    return [...SourceEdit.countsOf(SourceEdit.proseCommentsOf(texts.after, { path }))].some(
      ([comment, count]) => count > (known.get(comment) ?? 0),
    );
  }

  /**
   * Reports whether every comment and JSDoc block a write changes is a mild rewording of the one it
   * replaces in the same container, position and kind, with no directive comment among them.
   */
  public static isMildProseEdit(path: string, texts: ScriptTexts): boolean {
    if (!isScriptPath(path)) {
      return false;
    }
    const before = SourceEdit.scriptSideOf(texts.before, { path });
    const after = SourceEdit.scriptSideOf(texts.after, { path });
    const paired = pairedCommentsOf({ after: after.comments, before: before.comments });
    if (paired === null || paired.before.length === 0) {
      return false;
    }

    const isSameKind = paired.before.every((comment, index) => {
      const counterpart = paired.after.at(index);
      return (
        counterpart !== undefined &&
        SourceEdit.commentKindOf(comment) === SourceEdit.commentKindOf(counterpart)
      );
    });

    const isDirective = [...paired.before, ...paired.after].some(comment =>
      DirectiveComment.test(comment),
    );
    return (
      isSameKind &&
      !isDirective &&
      isMildRewording(paired, {
        afterIdentifiers: after.identifiers,
        beforeIdentifiers: before.identifiers,
      })
    );
  }

  public static of(input: unknown, { before }: SourceEditOptions = {}): SourceEdit {
    const path = stringField(input, 'file_path') ?? '';
    const edits = field(input, 'edits');
    if (!Array.isArray(edits)) {
      return new SourceEdit(SourceEdit.scopesOf(input, { path, text: before }));
    }
    let text = before;

    const each = edits.map(edit => {
      const scopes = SourceEdit.scopesOf(edit, { path, text });
      text = text === undefined ? undefined : SourceEdit.appliedTo(text, edit);
      return scopes;
    });

    const read = each.filter((scopes): scopes is TextKind[] => scopes !== null);
    return new SourceEdit(
      read.length === 0 || read.length !== each.length ? null : [...new Set(read.flat())],
    );
  }
}

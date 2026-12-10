import ts from 'typescript';

import { isJsxPath } from '../config/extensions.mts';

const RestrictedKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.BreakKeyword,
  ts.SyntaxKind.ContinueKeyword,
  ts.SyntaxKind.ReturnKeyword,
  ts.SyntaxKind.ThrowKeyword,
  ts.SyntaxKind.YieldKeyword,
]);

const UpdateKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.MinusMinusToken,
  ts.SyntaxKind.PlusPlusToken,
]);

/**
 * Defines the tokens that leave a scan of a fragment ambiguous: a template with substitutions,
 * whose closing parts the scanner reads as code, and a slash, which may open a regular expression
 * whose contents it reads as tokens.
 */
const AmbiguousKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.SlashEqualsToken,
  ts.SyntaxKind.SlashToken,
  ts.SyntaxKind.TemplateHead,
]);

const OpaqueKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.JsxText,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.RegularExpressionLiteral,
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
]);

/**
 * Defines one code token of a source text, a literal read whole, with where it sits.
 */
export interface SourceToken {
  readonly end: number;
  readonly kind: ts.SyntaxKind;
  /**
   * Whether a line break separates the token from the code token before it.
   */
  readonly lineBreak: boolean;
  readonly start: number;
  readonly text: string;
}

export interface SourceComment {
  /**
   * The index of the code token the comment sits in front of, so a comment moved to another
   * declaration, a pragma included, reads as changed.
   */
  readonly anchor: number;
  readonly end: number;
  readonly start: number;
  readonly text: string;
  /**
   * Whether code precedes the comment on its line, as against a comment on a line of its own.
   */
  readonly trailing: boolean;
}

interface OpaqueSpan {
  readonly end: number;
  readonly kind: ts.SyntaxKind;
  readonly skipFrom: number;
  readonly start: number;
}

interface ReadOptions {
  readonly opaque: readonly OpaqueSpan[];
  readonly variant: ts.LanguageVariant;
}

interface ReadResult {
  readonly isAmbiguous: boolean;
  readonly tokens: SourceTokens;
}

/**
 * Reads a source file or an edit fragment into its code tokens and its comments.
 */
export class SourceTokens {
  /**
   * The code tokens, in source order.
   */
  public readonly code: readonly SourceToken[];
  /**
   * The comments, in source order.
   */
  public readonly comments: readonly SourceComment[];

  private constructor(code: readonly SourceToken[], comments: readonly SourceComment[]) {
    this.code = code;
    this.comments = comments;
  }

  /**
   * The text of every identifier among the code tokens.
   */
  public get identifiers(): ReadonlySet<string> {
    return new Set(
      this.code.flatMap(token => (token.kind === ts.SyntaxKind.Identifier ? [token.text] : [])),
    );
  }

  private static isTrailing(text: string, start: number): boolean {
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    return text.slice(lineStart, start).trim() !== '';
  }

  private static opaqueSpansOf(file: ts.SourceFile): OpaqueSpan[] {
    const spans: OpaqueSpan[] = [];

    const visit = (node: ts.Node): void => {
      if (OpaqueKinds.has(node.kind)) {
        const start = node.getStart(file);
        spans.push({
          end: node.end,
          kind: node.kind,
          skipFrom: node.kind === ts.SyntaxKind.JsxText ? node.pos : start,
          start,
        });
      }
      ts.forEachChild(node, visit);
    };

    visit(file);
    return spans.toSorted((first, second) => first.skipFrom - second.skipFrom);
  }

  private static read(text: string, { opaque, variant }: ReadOptions): ReadResult {
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, variant, text);
    const code: SourceToken[] = [];
    const comments: SourceComment[] = [];
    let isAmbiguous = false;
    let lineBreak = false;
    let next = 0;
    for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
      const start = scanner.getTokenStart();
      while (next < opaque.length && opaque[next].end <= start) {
        next += 1;
      }
      const span = opaque.at(next);
      const tokenText = scanner.getTokenText();
      if (span !== undefined && span.skipFrom <= start) {
        scanner.resetTokenState(span.end);
        code.push({
          end: span.end,
          kind: span.kind,
          lineBreak,
          start: span.start,
          text: text.slice(span.start, span.end),
        });
        lineBreak = false;
      } else if (
        kind === ts.SyntaxKind.MultiLineCommentTrivia ||
        kind === ts.SyntaxKind.SingleLineCommentTrivia
      ) {
        isAmbiguous ||= scanner.isUnterminated();
        comments.push({
          anchor: code.length,
          end: scanner.getTokenEnd(),
          start,
          text: tokenText,
          trailing: SourceTokens.isTrailing(text, start),
        });
        lineBreak ||= tokenText.includes('\n');
      } else if (kind === ts.SyntaxKind.NewLineTrivia) {
        lineBreak = true;
      } else if (kind !== ts.SyntaxKind.WhitespaceTrivia) {
        isAmbiguous ||= scanner.isUnterminated() || AmbiguousKinds.has(kind);
        code.push({ end: scanner.getTokenEnd(), kind, lineBreak, start, text: tokenText });
        lineBreak = false;
      }
    }
    return { isAmbiguous, tokens: new SourceTokens(code, comments) };
  }

  /**
   * Reads a parsed file.
   *
   * The parse marks where each string, template, regular expression and JSX text begins and ends,
   * so a `//` inside one is never read as a comment, as the scanner alone reads it.
   */
  public static ofFile(file: ts.SourceFile): SourceTokens {
    return SourceTokens.read(file.text, {
      opaque: SourceTokens.opaqueSpansOf(file),
      variant: file.languageVariant,
    }).tokens;
  }

  /**
   * Reads an edit fragment with the scanner alone, or returns null where a token is left
   * unterminated or reads ambiguously, which a caller treats as a change to code.
   */
  public static ofFragment(text: string, path: string): null | SourceTokens {
    const { isAmbiguous, tokens } = SourceTokens.read(text, {
      opaque: [],
      variant: isJsxPath(path) ? ts.LanguageVariant.JSX : ts.LanguageVariant.Standard,
    });
    return isAmbiguous ? null : tokens;
  }

  /**
   * Reports whether a line break before the code token at an index decides where a statement ends:
   * after one of the {@link RestrictedKinds}, such as `return`, or before `++` or `--`.
   */
  public isLineSensitive(index: number): boolean {
    const previous = index > 0 ? this.code.at(index - 1) : undefined;
    const token = this.code.at(index);
    return (
      (token !== undefined && UpdateKinds.has(token.kind)) ||
      (previous !== undefined && RestrictedKinds.has(previous.kind))
    );
  }
}

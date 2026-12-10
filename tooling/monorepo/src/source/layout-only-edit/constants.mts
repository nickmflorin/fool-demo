import ts from 'typescript';

export const PlainLiteral = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g;

const TemplateLiteral = /`(?:[^`\\]|\\[\s\S])*`/;

/**
 * Defines a block comment, including one that never closes.
 *
 * An Edit's fragment often ends inside a JSDoc block, so the comment's closing delimiter is not in
 * the text.
 */
const BlockComment = /\/\*[\s\S]*?(?:\*\/|$)/;

const LineComment = /\/\/[^\n]*/;

export const Segment = new RegExp(
  [
    String.raw`(?:${PlainLiteral.source})(?:\s*\+\s*(?:${PlainLiteral.source}))*`,
    TemplateLiteral.source,
    BlockComment.source,
    LineComment.source,
  ].join('|'),
  'g',
);

/**
 * Defines the `*` gutter of a JSDoc block's continuation lines, with the one space after it, and
 * the indentation of the closing delimiter.
 *
 * A JSDoc block is wrapped like Markdown, so a rewrap moves the gutter without changing the
 * comment's content, and the gutter's own spacing must not read as Markdown indentation.
 */
export const CommentGutter = /(?<=\n)[ \t]*(?:\*(?!\/) ?|(?=\*\/))/g;

/**
 * Defines the line break before a JSDoc tag line.
 *
 * Tag lines stay separate blocks in a comment's layout, because merging two would change what the
 * tags parse as.
 */
export const TagLine = /\n(?=[ \t]*@)/g;

export const ExampleTag = /(?<=\n|\/\*\*)[ \t]*@example\b/;

export const CommentEnd = /\s*(?:\*\/)?$/;

/**
 * Defines the code a chain of string literals may follow for its literals to be merged without
 * changing the value the expression evaluates to.
 *
 * Any other operator could group with the first literal alone, as `1 - 'a' + 'b'` evaluates to
 * `'NaNb'` where `1 - 'ab'` evaluates to `NaN`. A `+` after an operator or a keyword is unary, so
 * the expression `+'a' + 'b'` evaluates to `'NaNb'` where the merged `+'ab'` evaluates to `NaN`.
 */
export const FoldableBefore =
  /(?:^|[([{,:?]|=>|(?<![=!<>])=|(?<![\w$.])return|(?:[)\]'"`]|(?<![\w$])(?!(?:return|typeof|void|delete|await|yield|case|in|of|instanceof|new|throw|else|do|default|extends)\b)[\w$]+)\s*\+)$/;

/**
 * Defines the code a chain of string literals may precede for its literals to be merged without
 * changing the value the expression evaluates to.
 *
 * A member access, a call or an operator binding tighter than `+` applies to the last literal
 * alone, as `'a' + 'b'.length` evaluates to `'a1'` where `'ab'.length` evaluates to `2`.
 */
export const FoldableAfter = /^(?:$|[,)\]};:]|\?(?![.?])|\?\?|\+(?![+=]))/;

export const DelimiterLess = /^[`"']|[`"']$/g;

export const JsonFile = /\.jsonc?$/;

export const AutomaticSemicolonHazard =
  /\b(?:return|throw|break|continue|yield|async)\b(?:[ \t]|\/\/|\/\*\*\/)*\n|\n[ \t]*(?:\+\+|--|=>)/;

export const OwnLineBefore = /(?:^|\n)[ \t]*$/;

export const CommentOpener = /^\/[*/]/;

export const JsxText = />[^<>{}]*[A-Za-z0-9][^<>{}]*</;

export const FencedCode = /^[ \t]*(?:```|~~~)/m;

export const FenceLine = /^[ \t]*(?:```|~~~).*/m;

export const BareFenceLine = /^[ \t]*(?:`{3,}|~{3,})\s*$/;

export const FencedBlock = /^[ \t]*(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?)?\n[ \t]*\1[ \t]*$/gm;

export const NonSpace = /\S/;

const ListMarker = String.raw`(?:[-*+]|\d+[.)])`;

const BlockOpener = String.raw`[ \t]*(?:[|>]|(?:${ListMarker}|#{1,6}|[a-z][\w-]*:)(?:\s|$))`;

const IndentedLine = String.raw`(?= {4}| {0,3}\t)`;

/**
 * Defines the column width of a tab stop when a line's indentation is measured.
 *
 * CommonMark expands a tab in indentation to the next tab stop, and sets a stop every 4 columns.
 */
export const TabStop = 4;

export const ListItemLead = new RegExp(String.raw`^[ \t]*${ListMarker}(?:[ \t]+|$)`);

/**
 * Defines the source of a pattern matching an ATX heading's line, one after a list marker
 * included.
 *
 * A Markdown heading ends at its line break, so joining the next line onto it turns paragraph text
 * into heading text.
 */
const AtxHeadingLine = String.raw`[ \t]*(?:${ListMarker}[ \t]+)?#{1,6}(?:[ \t][^\n]*)?`;

/**
 * Defines the source of a pattern matching a setext heading's underline or a thematic break.
 *
 * Markdown gives either its meaning only on a line of its own.
 */
const DividerLine =
  String.raw`[ \t]*(?:[=-]+[ \t]*|(?:-[ \t]*){3,}|` + String.raw`(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})`;

/**
 * Defines the source of a pattern matching a line opening a quote, a link reference definition or
 * HTML.
 *
 * Markdown can give such a line's breaks a meaning, so folding one into a neighbor can change the
 * document.
 */
const StandaloneLine = String.raw`[ \t]*[<>\[][^\n]*`;

/**
 * Defines the source of a pattern matching the line break of a Markdown hard break, after a
 * backslash or two spaces.
 */
const HardBreak = String.raw`(?<=\\| {2})\n`;

export const BlockBoundary = new RegExp(
  [
    String.raw`\n(?:[ \t]*\n)+`,
    String.raw`\n(?=${BlockOpener}|${IndentedLine}|${StandaloneLine}|${DividerLine}(?:\n|$))`,
    String.raw`(?<=(?:^|\n)(?:${AtxHeadingLine}|${DividerLine}|${StandaloneLine}))\n`,
    HardBreak,
  ].join('|'),
);

export const TrailingIndent = /[ \t]*$/;

export const FrontMatter = /^---\n(?:.*\n)*?---[ \t]*(?=\n|$)/;

export const EdgeBreak = Object.freeze({
  Blank: 'blank',
  Line: 'line',
  None: 'none',
  Space: 'space',
} as const);

export type EdgeBreak = (typeof EdgeBreak)[keyof typeof EdgeBreak];

export const Whitespace = /\s+/g;

export const TableCellEdge = /\s*(?<!\\)\|\s*/g;

export const DelimiterRow = /^\|[\s|:-]*-[\s|:-]*$/;

export const DelimiterDashes = /-+/g;

export const RewritableKinds = [
  ts.SyntaxKind.CommaToken,
  ts.SyntaxKind.JsxText,
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.StringLiteral,
] as const satisfies readonly ts.SyntaxKind[];

export type RewritableKind = (typeof RewritableKinds)[number];

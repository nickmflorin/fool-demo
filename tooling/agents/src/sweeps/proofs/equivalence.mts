import ts from 'typescript';
import { isJsxPath, isScriptPath, isTypeScriptPath } from '@tooling/monorepo/config/extensions';
import { CommentDirectives } from '@tooling/monorepo/config/sweeps';
import { SourceTokens } from '@tooling/monorepo/source';

import type { ProofInput, StringsVerdict } from './types.mts';

/**
 * Defines the differences a {@link ScriptEquivalence} can be told to set aside.
 */
export const ScriptAllowance = Object.freeze({
  Commas: 'commas',
  Comments: 'comments',
  JsxText: 'jsxText',
  LineBreaks: 'lineBreaks',
  Parentheses: 'parentheses',
  StringChains: 'stringChains',
  StringText: 'stringText',
} as const);

export type ScriptAllowance = (typeof ScriptAllowance)[keyof typeof ScriptAllowance];

/**
 * Defines one comment a {@link ScriptScan} found, by its offsets in the text.
 */
export interface ScriptScanComment {
  readonly end: number;
  readonly kind: 'block' | 'line' | 'shebang';
  readonly start: number;
}

/**
 * Defines one code token of a {@link ScriptScan}: its kind, its text and whether a line break comes
 * before it.
 */
export type ScriptScanToken = readonly [ts.SyntaxKind, string, boolean];

/**
 * Defines what a scan of one text reports to a comparison of code bytes.
 */
export interface ScriptScan {
  readonly comments: readonly ScriptScanComment[];
  /**
   * The reason the text's trivia could not be scanned, or null where it could.
   */
  readonly error: null | string;
  /**
   * The reason the text's code does not parse, or null where it does.
   */
  readonly parseError: null | string;
  readonly tokens: readonly ScriptScanToken[];
}

/**
 * Defines how a {@link ScriptEquivalence} compares two texts.
 */
export interface ScriptEquivalenceOptions {
  /**
   * The differences the comparison sets aside.
   */
  readonly allow: readonly ScriptAllowance[];
  /**
   * Whether the texts are fragments, which are compared by their tokens because they may not parse.
   *
   * @default false
   */
  readonly isFragment?: boolean;
  /**
   * The name a difference report gives to what it compared.
   *
   * @default 'syntax tree'
   */
  readonly label?: 'syntax' | 'syntax tree';
  /**
   * A callback that scans a text in place of the TypeScript source scan, for a comparison of code
   * bytes.
   */
  readonly scan?: (text: string) => ScriptScan;
}

interface ScriptTokenPair {
  readonly after: readonly string[];
  readonly before: readonly string[];
}

const TemplateMarker = '\u0001';
const SiteMarker = '\u0002';
const DiffSnippetLength = 50;
const JsxLineBreakPattern = /\r\n|\n|\r/;
const WhitespaceRunPattern = /\s+/g;
const JsxLeadingSpacePattern = /^ +/;
const JsxTrailingSpacePattern = / +$/;
const StringToken = 'STR';

/**
 * Defines the token that records where a string operand coerces the non-string operand before it.
 *
 * Under ECMAScript's `+`, the left operand's conversion to a primitive (`Symbol.toPrimitive`,
 * `valueOf`, `toString`) runs after the right operand is evaluated, so the grouping decides whether
 * that conversion runs before or after a template substitution's side effects.
 */
const CoercionToken = 'COERCE';

const FragmentStringPrefix = 'string:';
const IdentifierPattern = /^[A-Za-z_$][\w$]*$/;

const ValueKeywords: ReadonlySet<string> = new Set([
  'await',
  'case',
  'in',
  'of',
  'return',
  'throw',
  'typeof',
  'yield',
]);

const StringTextKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
]);

const JsxTextKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.JsxText,
  ts.SyntaxKind.JsxTextAllWhiteSpaces,
]);

const FragmentTriviaKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.ConflictMarkerTrivia,
  ts.SyntaxKind.NonTextFileMarkerTrivia,
  ts.SyntaxKind.ShebangTrivia,
]);

const CloserKinds: ReadonlySet<string> = new Set([
  `${ts.SyntaxKind.CloseParenToken}`,
  `${ts.SyntaxKind.CloseBracketToken}`,
  `${ts.SyntaxKind.CloseBraceToken}`,
]);

const CommaToken = `${ts.SyntaxKind.CommaToken}:,`;

const scriptKindOf = (path: string): ts.ScriptKind => {
  if (isJsxPath(path)) {
    return ts.ScriptKind.TSX;
  }
  return isTypeScriptPath(path) ? ts.ScriptKind.TS : ts.ScriptKind.JS;
};

/**
 * Parses the text as a source file, in the dialect the path's extension names.
 */
export const sourceFileOf = (text: string, path: string): ts.SourceFile =>
  ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, scriptKindOf(path));

/**
 * Judges whether a node is a string literal, a template, or a `+` chain of nothing else, looking
 * through parentheses.
 */
export const isStringChain = (node: ts.Node): boolean =>
  ts.isStringLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  ts.isTemplateExpression(node) ||
  (ts.isParenthesizedExpression(node) && isStringChain(node.expression)) ||
  (ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
    isStringChain(node.left) &&
    isStringChain(node.right));

const substitutionsOf = (node: ts.Node): ts.Expression[] => {
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.map(span => span.expression);
  }
  if (ts.isParenthesizedExpression(node)) {
    return substitutionsOf(node.expression);
  }
  if (ts.isBinaryExpression(node)) {
    return [...substitutionsOf(node.left), ...substitutionsOf(node.right)];
  }
  return [];
};

const templateTextOf = (node: ts.TemplateExpression | ts.TemplateLiteralTypeNode): string =>
  [node.head.text, ...node.templateSpans.map(span => `${TemplateMarker}${span.literal.text}`)].join(
    '',
  );

const chainTextOf = (node: ts.Node): string => {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  if (ts.isTemplateExpression(node)) {
    return templateTextOf(node);
  }
  if (ts.isParenthesizedExpression(node)) {
    return chainTextOf(node.expression);
  }
  return node.getChildren().map(chainTextOf).join('');
};

const jsxTextValueOf = (text: string): string => {
  const lines = text.split(JsxLineBreakPattern).map(line => line.replaceAll('\t', ' '));
  return lines
    .map((line, index) => {
      const start = index === 0 ? line : line.replace(JsxLeadingSpacePattern, '');
      return index === lines.length - 1 ? start : start.replace(JsxTrailingSpacePattern, '');
    })
    .filter(line => line !== '')
    .join(' ');
};

const isJsDocNode = (node: ts.Node): boolean =>
  node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode;

const isPlusOperator = (node: ts.BinaryExpression): boolean =>
  node.operatorToken.kind === ts.SyntaxKind.PlusToken;

const isPlusBinary = (node: ts.Node): node is ts.BinaryExpression =>
  ts.isBinaryExpression(node) && isPlusOperator(node);

const isPlusTreeRoot = (node: ts.Node): node is ts.BinaryExpression =>
  isPlusBinary(node) && !isPlusBinary(node.parent);

const treeOperandsOf = (node: ts.Expression): ts.Expression[] =>
  isPlusBinary(node) ? [...treeOperandsOf(node.left), node.right] : [node];

const plusOperandsOf = (node: ts.Expression): ts.Expression[] =>
  ts.isBinaryExpression(node) && isPlusOperator(node) && !isStringChain(node)
    ? [...plusOperandsOf(node.left), node.right]
    : [node];

const stringStreamOf = (text: string, path: string): string => {
  const file = sourceFileOf(text, path);
  const sites: string[] = [];

  const walk = (node: ts.Node): void => {
    if (ts.isBinaryExpression(node) && isPlusOperator(node) && !isStringChain(node)) {
      let run: ts.Expression[] = [];

      const flush = (): void => {
        if (run.length > 0) {
          sites.push(run.map(operand => chainTextOf(operand)).join(''));
          run.flatMap(operand => substitutionsOf(operand)).forEach(walk);
          run = [];
        }
      };

      for (const operand of plusOperandsOf(node)) {
        if (isStringChain(operand)) {
          run.push(operand);
        } else {
          flush();
          walk(operand);
        }
      }
      flush();
      return;
    }
    if (isStringChain(node)) {
      sites.push(chainTextOf(node));
      substitutionsOf(node).forEach(walk);
      return;
    }
    if (ts.isTemplateLiteralTypeNode(node)) {
      sites.push(templateTextOf(node));
      node.templateSpans.forEach(span => walk(span.type));
      return;
    }
    ts.forEachChild(node, walk);
  };

  walk(file);
  return sites.join(SiteMarker);
};

const sortedCharacters = (text: string): string => [...text].sort().join('');

/**
 * Resolves how a rewrite changed a file's string text: `EXACT` where the text is identical or the
 * path is not a script, `REORDERED` where it holds the same characters in a different order, which
 * needs a human look, and `DIFF` with the offset and a snippet of each side otherwise.
 */
export const stringsProof = ({ afterText, beforeText, path }: ProofInput): StringsVerdict => {
  if (!isScriptPath(path)) {
    return { verdict: 'EXACT' };
  }
  const before = stringStreamOf(beforeText, path);
  const after = stringStreamOf(afterText, path);
  if (before === after) {
    return { verdict: 'EXACT' };
  }
  if (sortedCharacters(before) === sortedCharacters(after)) {
    return { verdict: 'REORDERED' };
  }
  let at = 0;
  while (at < before.length && before[at] === after[at]) {
    at++;
  }
  return {
    after: after.slice(at, at + DiffSnippetLength),
    at,
    before: before.slice(at, at + DiffSnippetLength),
    verdict: 'DIFF',
  };
};

const isFragmentString = (token: string | undefined): boolean =>
  token?.startsWith(FragmentStringPrefix) === true;

const isCallee = (token: string | undefined): boolean =>
  token !== undefined &&
  (token === ')' || token === ']' || (IdentifierPattern.test(token) && !ValueKeywords.has(token)));

const cookedValueOf = (literal: string): string => {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    ts.LanguageVariant.Standard,
    literal,
  );
  scanner.scan();
  return scanner.getTokenValue();
};

const sourceScanOf = (file: ts.SourceFile): ScriptScan => {
  const { code, comments } = SourceTokens.ofFile(file);
  return {
    comments: comments.map(({ end, start, text }) => ({
      end,
      kind: text.startsWith('//') ? 'line' : 'block',
      start,
    })),
    error: null,
    parseError: null,
    tokens: code.map(({ kind, lineBreak, text }): ScriptScanToken => [kind, text, lineBreak]),
  };
};

const commentDifferenceOf = ({ afterText, beforeText, path }: ProofInput): null | string => {
  const { comments } = SourceTokens.ofFile(sourceFileOf(beforeText, path));
  const { comments: after } = SourceTokens.ofFile(sourceFileOf(afterText, path));
  const at = comments.findIndex((comment, index) => comment.text !== after.at(index)?.text);
  if (at >= 0) {
    return `comment ${at} differs`;
  }
  return comments.length === after.length ? null : 'comment count differs';
};

const codePiecesOf = (text: string, comments: readonly ScriptScanComment[]): string[] => {
  const pieces: string[] = [];
  let position = 0;
  let index = 0;
  while (index < comments.length) {
    const { start } = comments[index];
    let { end } = comments[index];
    while (
      index + 1 < comments.length &&
      text.slice(end, comments[index + 1].start).trim() === ''
    ) {
      index++;
      ({ end } = comments[index]);
    }
    pieces.push(text.slice(position, start));
    position = end;
    index++;
  }
  pieces.push(text.slice(position));
  return pieces;
};

/**
 * Judges whether a rewritten script is equivalent to its original under the differences it is told
 * to set aside.
 *
 * Where comments are set aside, a directive is still compared: a comment that switches a lint rule
 * off, expects a type error, turns formatting off or is a `/// <reference` comment (compared after
 * whitespace normalization), and a leading shebang line. An added, removed or changed directive is
 * a difference, because it changes how the code is run or checked.
 */
export class ScriptEquivalence {
  private readonly allowed: ReadonlySet<ScriptAllowance>;
  private readonly isFragment: boolean;
  private readonly label: 'syntax' | 'syntax tree';
  private readonly scan: ((text: string) => ScriptScan) | undefined;

  public constructor({
    allow,
    isFragment = false,
    label = 'syntax tree',
    scan,
  }: ScriptEquivalenceOptions) {
    this.allowed = new Set(allow);
    this.isFragment = isFragment;
    this.label = label;
    this.scan = scan;
  }

  /**
   * Resolves the first difference between the two texts that the allowances do not set aside, or
   * null where there is none.
   */
  public differenceOf(before: string, after: string, path: string): null | string {
    const input: ProofInput = { afterText: after, beforeText: before, path };
    const comments = this.allowed.has(ScriptAllowance.Comments)
      ? this.directiveDifferenceOf(input)
      : commentDifferenceOf(input);
    if (comments !== null) {
      return comments;
    }
    if (!this.allowed.has(ScriptAllowance.LineBreaks)) {
      return this.codeBytesDifferenceOf(input);
    }
    return this.isFragment ? this.fragmentDifferenceOf(input) : this.treeDifferenceOf(input);
  }

  private appendFragmentToken(tokens: string[], token: string): void {
    if ((token === ')' || token === ']' || token === '}') && tokens.at(-1) === ',') {
      tokens.pop();
    }
    if (this.allowed.has(ScriptAllowance.StringChains)) {
      if (isFragmentString(token) && tokens.at(-1) === '+' && isFragmentString(tokens.at(-2))) {
        const [previous] = tokens.splice(-2);
        tokens.push(previous + token.slice(FragmentStringPrefix.length));
        return;
      }
      if (
        token === ')' &&
        isFragmentString(tokens.at(-1)) &&
        tokens.at(-2) === '(' &&
        !isCallee(tokens.at(-3))
      ) {
        const [, text] = tokens.splice(-2);
        this.appendFragmentToken(tokens, text);
        return;
      }
    }
    tokens.push(token);
  }

  private codeBytesDifferenceOf({ afterText, beforeText, path }: ProofInput): null | string {
    const scanOf = (text: string): ScriptScan =>
      this.scan?.(text) ?? sourceScanOf(sourceFileOf(text, path));

    const scannedBefore = scanOf(beforeText);
    const scannedAfter = scanOf(afterText);
    if (
      (scannedAfter.error !== null && scannedBefore.error === null) ||
      (scannedAfter.parseError !== null && scannedBefore.parseError === null)
    ) {
      return `output does not parse: ${scannedAfter.error ?? scannedAfter.parseError}`;
    }
    if (scannedBefore.error !== null) {
      return `input trivia: ${scannedBefore.error}`;
    }
    if (scannedBefore.tokens.length !== scannedAfter.tokens.length) {
      return 'token count differs';
    }
    for (const [
      position,
      [beforeKind, beforeToken, beforeBreak],
    ] of scannedBefore.tokens.entries()) {
      const [afterKind, afterToken, afterBreak] = scannedAfter.tokens[position];
      if (beforeKind !== afterKind || beforeToken !== afterToken) {
        return `token ${position} differs: ${beforeToken} vs ${afterToken}`;
      }
      if (beforeBreak !== afterBreak) {
        return `line break before token ${position} (${beforeToken}) differs`;
      }
    }
    const piecesBefore = codePiecesOf(
      beforeText,
      scannedBefore.comments.filter(comment => comment.kind !== 'shebang'),
    );
    const piecesAfter = codePiecesOf(
      afterText,
      scannedAfter.comments.filter(comment => comment.kind !== 'shebang'),
    );
    if (piecesBefore.length !== piecesAfter.length) {
      return 'comment group count differs';
    }
    for (const [position, piece] of piecesBefore.entries()) {
      if (piece !== piecesAfter[position]) {
        return `code outside comments differs at piece ${position}`;
      }
    }
    return null;
  }

  private directiveDifferenceOf({ afterText, beforeText, path }: ProofInput): null | string {
    const before = this.directivesOf(beforeText, path);
    const after = this.directivesOf(afterText, path);
    if (before === null || after === null) {
      return null;
    }
    if (before.length !== after.length) {
      return 'directive comment count differs';
    }
    const at = before.findIndex((directive, index) => directive !== after.at(index));
    return at < 0 ? null : `directive comment ${at} differs`;
  }

  private directivesOf(text: string, path: string): null | string[] {
    const tokens = this.isFragment
      ? SourceTokens.ofFragment(text, path)
      : SourceTokens.ofFile(sourceFileOf(text, path));
    return tokens === null
      ? null
      : [
          ...text.split('\n', 1).filter(line => CommentDirectives.shebang.test(line)),
          ...tokens.comments
            .filter(
              comment =>
                CommentDirectives.marked.test(comment.text) ||
                CommentDirectives.reference.test(comment.text),
            )
            .map(comment => comment.text.replaceAll(WhitespaceRunPattern, ' ')),
        ];
  }

  private fragmentDifferenceOf({ afterText, beforeText, path }: ProofInput): null | string {
    const before = SourceTokens.ofFragment(beforeText, path);
    const after = SourceTokens.ofFragment(afterText, path);
    return before === null || after === null
      ? 'a fragment reads ambiguously'
      : this.tokenDifferenceOf({
          after: this.fragmentTokensOf(after),
          before: this.fragmentTokensOf(before),
        });
  }

  private fragmentTokensOf(fragment: SourceTokens): string[] {
    const tokens: string[] = [];
    for (const { kind, text } of fragment.code) {
      if (!FragmentTriviaKinds.has(kind)) {
        const isString =
          kind === ts.SyntaxKind.StringLiteral ||
          kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral;
        this.appendFragmentToken(
          tokens,
          isString ? `${FragmentStringPrefix}${cookedValueOf(text)}` : text,
        );
      }
    }
    return tokens;
  }

  private isFreeText(kind: ts.SyntaxKind): boolean {
    return (
      (StringTextKinds.has(kind) &&
        (this.allowed.has(ScriptAllowance.StringChains) ||
          this.allowed.has(ScriptAllowance.StringText))) ||
      (JsxTextKinds.has(kind) && this.allowed.has(ScriptAllowance.JsxText))
    );
  }

  private tokenDifferenceOf({ after, before }: ScriptTokenPair): null | string {
    let index = 0;
    while (index < before.length && index < after.length && before[index] === after[index]) {
      index++;
    }
    if (index === before.length && index === after.length) {
      return null;
    }
    return (
      `${this.label} differs at token ${index}: before=${before.at(index) ?? '<end>'} ` +
      `after=${after.at(index) ?? '<end>'}`
    );
  }

  private treeDifferenceOf(input: ProofInput): null | string {
    if (
      this.allowed.has(ScriptAllowance.StringChains) &&
      !this.allowed.has(ScriptAllowance.StringText)
    ) {
      const { verdict } = stringsProof(input);
      if (verdict !== 'EXACT') {
        return `string text differs (${verdict})`;
      }
    }
    return this.tokenDifferenceOf({
      after: this.treeTokensOf(sourceFileOf(input.afterText, input.path)),
      before: this.treeTokensOf(sourceFileOf(input.beforeText, input.path)),
    });
  }

  private treeTokensOf(file: ts.SourceFile): string[] {
    const tokens: string[] = [];
    const dropsParentheses = this.allowed.has(ScriptAllowance.Parentheses);
    const dropsCommas = this.allowed.has(ScriptAllowance.Commas);
    const collapsesChains = this.allowed.has(ScriptAllowance.StringChains);
    const comparesJsxValue = !this.allowed.has(ScriptAllowance.JsxText);

    const walkPlusTree = (root: ts.BinaryExpression): void => {
      tokens.push('{+');
      let previousIsString = false;
      for (const [position, operand] of treeOperandsOf(root).entries()) {
        const isString = isStringChain(operand);
        if (isString && !previousIsString) {
          tokens.push(StringToken);
        }
        if (isString) {
          substitutionsOf(operand).forEach(walk);
        } else {
          walk(operand);
        }
        if (isString && !previousIsString && position > 0) {
          tokens.push(CoercionToken);
        }
        previousIsString = isString;
      }
      tokens.push('}');
    };

    const walk = (node: ts.Node): void => {
      if (isJsDocNode(node)) {
        return;
      }
      if (dropsParentheses && ts.isParenthesizedExpression(node)) {
        walk(node.expression);
        return;
      }
      if (collapsesChains && isStringChain(node)) {
        tokens.push(StringToken);
        substitutionsOf(node).forEach(walk);
        return;
      }
      if (collapsesChains && isPlusTreeRoot(node)) {
        walkPlusTree(node);
        return;
      }
      if (comparesJsxValue && ts.isJsxText(node)) {
        const value = jsxTextValueOf(node.text);
        if (value !== '') {
          tokens.push(`${node.kind}:${value}`);
        }
        return;
      }
      if (
        comparesJsxValue &&
        ts.isJsxExpression(node) &&
        !node.expression &&
        !node.dotDotDotToken
      ) {
        return;
      }
      const children = node.getChildren(file);
      if (children.length === 0) {
        const isDropped =
          node.kind === ts.SyntaxKind.EndOfFileToken ||
          (dropsCommas && node.kind === ts.SyntaxKind.CommaToken);
        if (!isDropped) {
          tokens.push(
            this.isFreeText(node.kind) ? `${node.kind}` : `${node.kind}:${node.getText(file)}`,
          );
        }
        return;
      }
      if (dropsParentheses) {
        tokens.push(`{${node.kind}`);
      }
      for (const child of children) {
        walk(child);
      }
      if (dropsParentheses) {
        tokens.push('}');
      }
    };

    walk(file);
    return tokens.filter(
      (token, index) =>
        !(token === CommaToken && CloserKinds.has((tokens[index + 1] ?? '').split(':')[0])),
    );
  }
}

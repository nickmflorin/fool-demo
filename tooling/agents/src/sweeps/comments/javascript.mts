import ts from 'typescript';
import { MaxLineWidth } from '@tooling/monorepo/config/sweeps';
import { SourceTokens } from '@tooling/monorepo/source';

import type { FormResult, RunResult } from './forms.mts';
import type {
  AnalyzeOptions,
  ScriptLang,
  SkipInfo,
  TextPair,
  TransformOptions,
  TransformResult,
} from './types.mts';

import { ScriptEquivalence } from '../proofs/index.mts';

import { caseEntryOf } from './case.mts';
import { durableEntryOf } from './durable.mts';
import { reflowBare, reflowRun, reflowStarred } from './forms.mts';
import { lineOf, lineStartsOf } from './line-index.mts';
import { isDirective, isHistory, isTodo, ledgerReasons, refKinds } from './queues.mts';
import { width } from './text.mts';

type CommentKind = 'block' | 'line' | 'shebang';

type TokenRecord = readonly [ts.SyntaxKind, string, boolean];

interface RawComment {
  readonly end: number;
  readonly kind: CommentKind;
  readonly leafAfter: ts.Node;
  readonly start: number;
}

interface ScannedComment extends RawComment {
  readonly endLine: number;
  readonly lead: string;
  readonly line: number;
  readonly standalone: boolean;
  readonly text: string;
  readonly trail: string;
}

interface CommentUnit {
  readonly first: ScannedComment;
  readonly kind: 'run' | CommentKind;
  readonly last: ScannedComment;
  readonly members: ScannedComment[];
}

interface UnitOutcome {
  readonly form: string;
  readonly result: FormResult | RunResult;
}

interface ReflowContext {
  readonly expand: boolean;
  readonly fence: boolean;
  readonly maxWidth: number;
  readonly refsAuto: boolean;
  readonly skip: (details: SkipDetails) => void;
  readonly strip: boolean;
  readonly wrap: boolean;
}

interface SkipDetails {
  readonly comment: ScannedComment;
  readonly form: string;
  readonly partial?: boolean;
  readonly reason: string;
}

interface DeclarationContext {
  readonly body: boolean;
  readonly insideBody: boolean;
  readonly objectProp: boolean;
}

const ScriptKinds: Readonly<
  Record<ScriptLang, { readonly fileName: string; readonly kind: ts.ScriptKind }>
> = {
  cjs: { fileName: 'x.js', kind: ts.ScriptKind.JS },
  cts: { fileName: 'x.ts', kind: ts.ScriptKind.TS },
  js: { fileName: 'x.js', kind: ts.ScriptKind.JS },
  json5: { fileName: 'x.json', kind: ts.ScriptKind.JSON },
  jsonc: { fileName: 'x.json', kind: ts.ScriptKind.JSON },
  jsx: { fileName: 'x.jsx', kind: ts.ScriptKind.JSX },
  mjs: { fileName: 'x.js', kind: ts.ScriptKind.JS },
  mts: { fileName: 'x.ts', kind: ts.ScriptKind.TS },
  ts: { fileName: 'x.ts', kind: ts.ScriptKind.TS },
  tsx: { fileName: 'x.tsx', kind: ts.ScriptKind.TSX },
};

const FunctionLikeKinds: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.FunctionExpression,
  ts.SyntaxKind.ArrowFunction,
  ts.SyntaxKind.MethodDeclaration,
  ts.SyntaxKind.Constructor,
  ts.SyntaxKind.GetAccessor,
  ts.SyntaxKind.SetAccessor,
]);

// cspell:ignore licen
const LicensePattern = /copyright|licen[cs]e|spdx/i;
const UrlTokenPattern = /^<?https?:\/\//;
const UrlTokenMinWidth = 40;
const OutlineSeparatorPattern = /\s+/;
const JsxLeadPattern = /^\s*\{$/;
const JsxTrailPattern = /^\}\s*$/;
const IndentOnlyPattern = /^ *$/;
const DisableDirectiveWithReasonPattern =
  /^\/\* (eslint-disable(?:-next-line)?|eslint-enable)\b.*? -- /s;
const StarredOpenPattern = /^\/\*\s*\n/;
const SpecPathPattern = /\.(test|spec)\.[cm]?[jt]sx?$/;
const DocGutterPattern = /^\s*\*\s?/;

const isDiagnosticLike = (value: unknown): value is ts.Diagnostic =>
  typeof value === 'object' && value !== null && 'messageText' in value;

const parseErrorOf = (sourceFile: ts.SourceFile): null | string => {
  const diagnostics: unknown = Reflect.get(sourceFile, 'parseDiagnostics');
  const first = [diagnostics].flat().find(isDiagnosticLike);
  return first === undefined
    ? null
    : `parse error: ${ts.flattenDiagnosticMessageText(first.messageText, ' ')}`;
};

const leafAt = (node: ts.Node, sourceFile: ts.SourceFile, start: number): ts.Node => {
  const child = node
    .getChildren(sourceFile)
    .find(
      candidate =>
        (candidate.kind < ts.SyntaxKind.FirstJSDocNode ||
          candidate.kind > ts.SyntaxKind.LastJSDocNode) &&
        candidate.getStart(sourceFile) <= start &&
        start < candidate.end,
    );
  return child === undefined ? node : leafAt(child, sourceFile, start);
};

const withLineData = (text: string, starts: readonly number[], raw: RawComment): ScannedComment => {
  const commentText = text.slice(raw.start, raw.end);
  const line = lineOf(starts, raw.start);
  const lead = text.slice(starts[line], raw.start);
  const lineEnd = text.indexOf('\n', raw.end);
  const trail = text.slice(raw.end, lineEnd < 0 ? text.length : lineEnd);
  return {
    ...raw,
    endLine: lineOf(starts, raw.end),
    lead,
    line,
    standalone: lead.trim() === '' && trail.trim() === '',
    text: commentText,
    trail,
  };
};

const isUrlOnlyOverflow = (lines: readonly string[]): boolean =>
  lines.every(line =>
    line
      .trim()
      .split(OutlineSeparatorPattern)
      .some(token => width(token) > UrlTokenMinWidth && UrlTokenPattern.test(token)),
  );

const isNodeLike = (value: unknown): value is ts.Node =>
  typeof value === 'object' &&
  value !== null &&
  'getText' in value &&
  typeof value.getText === 'function';

const nameOfDeclaration = (node: ts.Node, sourceFile: ts.SourceFile): null | string => {
  if ('name' in node && isNodeLike(node.name)) {
    return node.name.getText(sourceFile);
  }
  if (ts.isVariableStatement(node)) {
    return node.declarationList.declarations.at(0)?.name.getText(sourceFile) ?? null;
  }
  return ts.isExportAssignment(node) ? 'default' : null;
};

const declarationAfter = (
  sourceFile: ts.SourceFile,
  leaf: ts.Node,
): { readonly name: null | string; readonly node: ts.Node } => {
  const start = leaf.getStart(sourceFile);
  let node = leaf;
  while (
    node.parent.kind !== ts.SyntaxKind.SourceFile &&
    node.parent.getStart(sourceFile) === start
  ) {
    node = node.parent;
  }
  return { name: nameOfDeclaration(node, sourceFile), node };
};

const contextOf = (leaf: ts.Node): DeclarationContext => {
  let insideBody = false;
  let objectProp = false;
  let body = false;
  ts.findAncestor(leaf.parent, current => {
    if (ts.isBlock(current) && FunctionLikeKinds.has(current.parent.kind)) {
      insideBody = true;
    }
    if (ts.isObjectLiteralExpression(current)) {
      objectProp = true;
    }
    if (
      ts.isBlock(current) ||
      ts.isClassLike(current) ||
      ts.isObjectLiteralExpression(current) ||
      ts.isInterfaceDeclaration(current) ||
      ts.isTypeLiteralNode(current) ||
      ts.isJsxElement(current) ||
      ts.isArrayLiteralExpression(current) ||
      ts.isCallExpression(current) ||
      ts.isEnumDeclaration(current)
    ) {
      body = true;
    }
    return false;
  });
  return { body, insideBody, objectProp };
};

/**
 * Owns the comments of one script, scanned from its text, and reflows and analyzes them.
 */
export class ScriptComments {
  public readonly comments: readonly ScannedComment[];
  public readonly error: null | string;
  public readonly firstStart: number;
  public readonly parseError: null | string;
  public readonly sourceFile: ts.SourceFile;
  public readonly starts: readonly number[];
  public readonly text: string;
  public readonly tokens: readonly TokenRecord[];

  public get units(): CommentUnit[] {
    const units: CommentUnit[] = [];
    let index = 0;
    while (index < this.comments.length) {
      const comment = this.comments[index];
      index++;
      if (
        comment.kind !== 'line' ||
        !comment.standalone ||
        isDirective(comment.text) ||
        comment.text.startsWith('///')
      ) {
        units.push({ first: comment, kind: comment.kind, last: comment, members: [comment] });
        continue;
      }
      const members = [comment];
      while (index < this.comments.length) {
        const following = this.comments[index];
        if (
          following.kind === 'line' &&
          following.standalone &&
          following.line === members[members.length - 1].line + 1 &&
          following.lead === comment.lead &&
          !isDirective(following.text) &&
          !following.text.startsWith('///')
        ) {
          members.push(following);
          index++;
        } else {
          break;
        }
      }
      units.push({ first: comment, kind: 'run', last: members[members.length - 1], members });
    }
    return units;
  }

  private readonly trailingByLine: ReadonlyMap<number, ScannedComment>;

  public constructor(text: string, lang: ScriptLang) {
    const { fileName, kind } = ScriptKinds[lang];
    const sourceFile = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, kind);
    const { code, comments } = SourceTokens.ofFile(sourceFile);
    const starts = lineStartsOf(text);
    const shebang = code.at(0);
    const hasShebang = shebang?.kind === ts.SyntaxKind.ShebangTrivia;

    const leafAfter = (anchor: number): ts.Node => {
      const token = code.at(anchor);
      return token === undefined
        ? sourceFile.endOfFileToken
        : leafAt(sourceFile, sourceFile, token.start);
    };

    const unterminated = comments.find(
      comment =>
        comment.text.startsWith('/*') && (comment.text.length < 4 || !comment.text.endsWith('*/')),
    );
    const raw: RawComment[] = [
      ...(hasShebang
        ? [{ end: shebang.end, kind: 'shebang' as const, leafAfter: leafAfter(1), start: 0 }]
        : []),
      ...comments.map(
        (comment): RawComment => ({
          end: comment.end,
          kind: comment.text.startsWith('//') ? 'line' : 'block',
          leafAfter: leafAfter(comment.anchor),
          start: comment.start,
        }),
      ),
    ];
    this.comments = raw.map(item => withLineData(text, starts, item));
    this.error =
      unterminated === undefined ? null : `unterminated comment at ${unterminated.start}`;
    this.firstStart = sourceFile.getStart(sourceFile);
    this.parseError = lang === 'json5' ? null : parseErrorOf(sourceFile);
    this.sourceFile = sourceFile;
    this.starts = starts;
    this.text = text;
    this.tokens = code
      .slice(hasShebang ? 1 : 0)
      .map((token): TokenRecord => [token.kind, token.text, token.lineBreak]);
    this.trailingByLine = new Map(
      this.comments
        .filter(comment => comment.kind === 'line' && !comment.standalone)
        .map((comment): [number, ScannedComment] => [comment.line, comment]),
    );
  }

  public analyze({ emit, firstLine = 0, inMarkdown = false, path }: AnalyzeOptions): void {
    if (this.error !== null) {
      return;
    }
    const isSpec = SpecPathPattern.test(path);
    for (const unit of this.units) {
      const { first, last } = unit;
      if (first.kind === 'shebang') {
        continue;
      }
      const startLine = firstLine + first.line + 1;
      const endLine = firstLine + last.endLine + 1;
      const body = unit.members.map(member => member.text).join('\n');
      const license =
        first === this.comments[0] &&
        first.start < this.firstStart &&
        LicensePattern.test(first.text);
      const directive = isDirective(first.text);
      const kinds = refKinds(body, false);
      const firstKind = kinds.at(0);
      if (firstKind !== undefined) {
        emit('refs', { endLine, kind: firstKind, kinds, path, startLine, text: body });
      }
      if (isTodo(body)) {
        emit('todos', { endLine, path, startLine, text: body });
      }
      if (isHistory(body)) {
        emit('history', { endLine, path, startLine, text: body });
      }
      if (!license && !inMarkdown) {
        const proseEntry = { endLine, path, startLine, text: body };
        const caseEntry = caseEntryOf(proseEntry);
        if (caseEntry !== null) {
          emit('case', caseEntry);
        }
        const durableEntry = durableEntryOf(proseEntry);
        if (durableEntry !== null) {
          emit('durable', durableEntry);
        }
      }
      const overflowing = unit.members.flatMap(member => this.overflowLinesOf(member));
      if (overflowing.length > 0 && !isUrlOnlyOverflow(overflowing)) {
        emit('skipped', {
          form: unit.kind === 'run' ? '//' : first.kind,
          line: startLine,
          path,
          reason: 'still overflows after reflow',
        });
      }
      const leaf = last.leafAfter;
      const isDoc = first.kind === 'block' && first.text.startsWith('/**') && first.text !== '/**/';
      if (!isDoc && !directive && !license && !inMarkdown) {
        emit('inline', {
          context: contextOf(leaf).body ? 'body' : 'top-level',
          endLine,
          nextCodeLine:
            leaf.kind === ts.SyntaxKind.EndOfFileToken
              ? null
              : this.lineTextAt(leaf.getStart(this.sourceFile)),
          path,
          startLine,
          text: body,
          trailing: !first.standalone,
        });
      }
      if (isDoc && !directive && !inMarkdown) {
        const docBody = first.text.includes('\n')
          ? first.text
              .split('\n')
              .slice(1, -1)
              .map(line => line.replace(DocGutterPattern, ''))
          : [first.text.slice(3, -2).trim()];
        const declaration = declarationAfter(this.sourceFile, leaf);
        const declarationContext = contextOf(leaf);
        const reasons = ledgerReasons({
          body: docBody,
          declName: declaration.name,
          insideBody: declarationContext.insideBody,
          isSpec,
        });
        if (!first.text.includes('\n')) {
          reasons.push('single-line block');
        }
        if (
          declarationContext.objectProp &&
          !declarationContext.insideBody &&
          ts.isPropertyAssignment(declaration.node)
        ) {
          reasons.push('doc on an object-literal property');
        }
        if (reasons.length > 0) {
          emit('ledger', { line: startLine, path, reason: reasons.join('; ') });
        }
      }
    }
  }

  public overflowLinesOf(comment: ScannedComment): string[] {
    const overflowing: string[] = [];
    for (let line = comment.line; line <= comment.endLine; line++) {
      const end = line + 1 < this.starts.length ? this.starts[line + 1] - 1 : this.text.length;
      const lineText = this.text.slice(this.starts[line], end);
      if (width(lineText) > MaxLineWidth) {
        overflowing.push(lineText);
      }
    }
    return overflowing;
  }

  public overflows(members: readonly ScannedComment[]): boolean {
    return members.some(member => this.overflowLinesOf(member).length > 0);
  }

  public transform({
    allowParseErrors = false,
    expand = true,
    fence = false,
    firstLine = 0,
    maxWidth = MaxLineWidth,
    onSkip,
    onStrip,
    refsAuto = true,
    strip,
    wrap = true,
  }: TransformOptions): TransformResult {
    if (this.error !== null) {
      return { error: this.error, type: 'error' };
    }
    if (this.parseError !== null && !allowParseErrors) {
      return { error: this.parseError, type: 'error' };
    }

    const skip = ({ comment, form, partial, reason }: SkipDetails): void => {
      const info: SkipInfo = {
        form,
        line: firstLine + comment.line + 1,
        reason,
        ...(partial === true ? { partial: true as const } : {}),
      };
      onSkip?.(info);
    };

    const context: ReflowContext = { expand, fence, maxWidth, refsAuto, skip, strip, wrap };
    const edits: { readonly end: number; readonly out: string; readonly start: number }[] = [];
    let reflowed = 0;
    let stripped = 0;
    for (const unit of this.units) {
      const outcome = this.reflowUnit(context, unit);
      if (outcome === null) {
        continue;
      }
      const { form, result } = outcome;
      if (result.status === 'skip') {
        if (!result.quiet || this.overflows(unit.members)) {
          skip({ comment: unit.first, form, reason: result.reason });
        }
      } else if (result.notes.length > 0) {
        skip({
          comment: unit.first,
          form,
          partial: true,
          reason: `verbatim inside: ${[...new Set(result.notes)].join(', ')}`,
        });
      }
      if (result.status === 'changed') {
        edits.push({
          end: unit.last.end,
          out: 'outLines' in result ? result.outLines.join(`\n${unit.first.lead}`) : result.out,
          start: unit.first.start,
        });
        reflowed++;
        stripped += result.stripped;
        for (const stripText of result.strips) {
          onStrip?.({ line: firstLine + unit.first.line + 1, ...stripText });
        }
      }
    }
    let out = this.text;
    for (const edit of edits.toSorted((left, right) => right.start - left.start)) {
      out = out.slice(0, edit.start) + edit.out + out.slice(edit.end);
    }
    return { out, reflowed, stripped, type: 'done' };
  }

  private lineTextAt(position: number): string {
    const lineEnd = this.text.indexOf('\n', position);
    return this.text
      .slice(this.starts[lineOf(this.starts, position)], lineEnd < 0 ? this.text.length : lineEnd)
      .trim();
  }

  private reflowUnit(
    { expand, fence, maxWidth, refsAuto, skip, strip, wrap }: ReflowContext,
    { first, kind, members }: CommentUnit,
  ): null | UnitOutcome {
    const overflows = (): boolean => this.overflows(members);
    if (first.kind === 'shebang') {
      return null;
    }
    if (
      first === this.comments[0] &&
      first.start < this.firstStart &&
      LicensePattern.test(first.text)
    ) {
      if (overflows()) {
        skip({ comment: first, form: 'license', reason: 'license header overflows' });
      }
      return null;
    }
    if (kind === 'run') {
      const previousTrailing = this.trailingByLine.get(first.line - 1);
      if (previousTrailing?.lead.length === first.lead.length) {
        if (overflows()) {
          skip({ comment: first, form: '//', reason: 'continues a trailing comment' });
        }
        return null;
      }
      if (first.lead.includes('\t')) {
        if (overflows()) {
          skip({ comment: first, form: '//', reason: 'tab indentation' });
        }
        return null;
      }
      return {
        form: '//',
        result: reflowRun({
          fence,
          ind: first.lead,
          lang: 'js',
          lines: members.map(member => member.text),
          marker: '//',
          maxWidth,
          refsAuto,
          strip,
          wrap,
        }),
      };
    }
    if (kind === 'line') {
      if (overflows()) {
        skip({
          comment: first,
          form: '//',
          reason: first.standalone ? 'directive overflows' : 'trailing comment overflows',
        });
      }
      return null;
    }
    const isJsx = JsxLeadPattern.test(first.lead) && JsxTrailPattern.test(first.trail);
    if (isDirective(first.text)) {
      if (
        DisableDirectiveWithReasonPattern.test(first.text) &&
        first.standalone &&
        IndentOnlyPattern.test(first.lead) &&
        (first.text.includes('\n') || overflows())
      ) {
        return {
          form: 'directive',
          result: reflowBare({
            col: first.lead.length,
            directive: true,
            fence,
            lang: 'js',
            maxWidth,
            refsAuto,
            strip: false,
            text: first.text,
            wrap,
          }),
        };
      }
      if (overflows()) {
        skip({ comment: first, form: 'directive', reason: 'directive overflows' });
      }
      return null;
    }
    if (!first.standalone && !isJsx) {
      if (overflows()) {
        skip({ comment: first, form: 'block', reason: 'trailing or inline comment overflows' });
      }
      return null;
    }
    if (first.lead.includes('\t')) {
      if (overflows()) {
        skip({ comment: first, form: 'block', reason: 'tab indentation' });
      }
      return null;
    }
    if (first.text.startsWith('/**') && first.text !== '/**/') {
      if (isJsx) {
        if (overflows()) {
          skip({ comment: first, form: 'jsdoc', reason: 'doc inside a JSX expression' });
        }
        return null;
      }
      return {
        form: 'jsdoc',
        result: reflowStarred({
          expand,
          fence,
          ind: first.lead,
          lang: 'js',
          maxWidth,
          opener: '/**',
          refsAuto,
          strip,
          tags: true,
          text: first.text,
          wrap,
        }),
      };
    }
    if (
      StarredOpenPattern.test(first.text) &&
      first.text.split('\n')[1]?.startsWith(`${first.lead} *`)
    ) {
      return {
        form: 'starred',
        result: reflowStarred({
          expand: false,
          fence,
          ind: first.lead,
          lang: 'js',
          maxWidth,
          opener: '/*',
          refsAuto,
          strip,
          tags: false,
          text: first.text,
          wrap,
        }),
      };
    }
    return {
      form: isJsx ? 'jsx-block' : 'block',
      result: reflowBare({
        col: first.lead.length,
        fence,
        lang: 'js',
        maxWidth,
        refsAuto,
        strip,
        text: first.text,
        trail: isJsx ? '}' : '',
        wrap,
      }),
    };
  }
}

export const proveScript = ({ after, before }: TextPair, lang: ScriptLang): null | string =>
  new ScriptEquivalence({
    allow: ['comments'],
    scan: text => new ScriptComments(text, lang),
  }).differenceOf(before, after, ScriptKinds[lang].fileName);

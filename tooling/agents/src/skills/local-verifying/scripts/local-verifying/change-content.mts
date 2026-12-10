import { extname } from 'node:path';

import ts from 'typescript';
import { z } from 'zod';
import { JavaScriptExtensions, TypeScriptExtensions } from '@tooling/monorepo/config/extensions';
import type { SourceComment } from '@tooling/monorepo/source';
import { SourceTokens } from '@tooling/monorepo/source';

/**
 * Defines what a file's change reached, in terms of what a checker can see of it:
 *
 * 1. **`comment`**: the narrowest class. The change moved comment text and nothing the compiler or
 *    a test runner reads, so a typecheck and a suite run against it produce what they produced
 *    before it. A pragma on the same line as code, and a line break that decides where a statement
 *    ends, are not comment text.
 * 2. **`body`**: the change moved statements or line breaks inside functions whose types are
 *    written out, so the file's declared surface (everything an importer's typecheck reads of it)
 *    is what it was, while what the code does at runtime is not.
 * 3. **`code`**: everything else, which is what every undecidable case resolves to.
 */
export const ContentClasses = ['body', 'code', 'comment'] as const;

export type ContentClass = (typeof ContentClasses)[number];

/**
 * Defines how far a file's change can be observed, in terms of which workspaces have anything to
 * re-verify.
 *
 * The owning workspace is the one whose directory holds the file, and its dependents are the
 * workspaces importing from it. The reaches, from narrowest to widest:
 *
 * 1. **`none`**: no typecheck and no suite.
 * 2. **`owner-only`**: the owning workspace's typecheck and suite and nothing downstream.
 * 3. **`runtime`**: those two, and the suite of each dependent, whose type program is unchanged.
 * 4. **`full`**: the typecheck and the suite of the owning workspace and of every dependent, which
 *    is what every undecidable case resolves to.
 */
export const ChangeReaches = ['full', 'none', 'owner-only', 'runtime'] as const;

export type ChangeReach = (typeof ChangeReaches)[number];

/**
 * Defines the extensions a bundler reads and neither a typecheck nor a suite does: stylesheets,
 * images and fonts.
 *
 * A module imports one of these by path, the compiler types the import through an ambient wildcard
 * declaration, and a test runner stubs it, so an edit to one changes no type program and no test
 * result in a workspace downstream. That holds while no dependent's `vitest.config.ts` sets
 * `test.css`, which turns a `?inline` stylesheet import into real text. The owner still runs,
 * because it is the one workspace whose own configuration may read the file.
 */
const OwnerReachExtensions = [
  '.css',
  '.gif',
  '.ico',
  '.jpeg',
  '.jpg',
  '.png',
  '.svg',
  '.webp',
  '.woff',
  '.woff2',
];

/**
 * Defines the extensions whose comments the compiler discards, so a comment-only change to one is
 * invisible to a typecheck and to every suite compiled from it.
 */
const DottedTypeScriptExtensions = TypeScriptExtensions.map(extension => `.${extension}`);

/**
 * Defines the extensions whose doc blocks can carry types rather than prose.
 *
 * A `@param {string[]}` tag is a type wherever `checkJs` is on for the project reading the file and
 * prose wherever it is off, and the two disagree inside this repository: `scripts/tsconfig.json`
 * sets it for the editor while `scripts/tsconfig.typecheck.json` clears it for the run. This module
 * resolves no project, so a doc block in this family counts as part of the program and editing one
 * runs the checks.
 */
const DottedJavaScriptExtensions = JavaScriptExtensions.map(extension => `.${extension}`);

/**
 * Defines the comment shapes that change what a checker does rather than what a reader knows.
 *
 * Each is an instruction to a tool (a suppressed rule, an ignored branch, a declaration pulled into
 * the program, a word granted to the dictionary), so adding, removing or moving one changes that
 * tool's output over an otherwise identical program.
 */
const PragmaPatterns = [
  /eslint-(?:disable|enable|env)/,
  /prettier-ignore/,
  /@ts-(?:check|nocheck|ignore|expect-error)/,
  /^\/\/\/\s*<reference/,
  /(?:istanbul|c8|v8)\s+ignore/,
  /(?:cspell|spell-?checker)\s*:/i,
  /@vitest-environment/,
];

/**
 * Defines one side of a change: the token stream the compiler reads, and the comments it does not.
 */
interface SourceSignature {
  /**
   * The comments, each anchored to the code token it sits in front of and marked where it trails
   * code on its line.
   */
  readonly comments: readonly SourceComment[];
  /**
   * The token stream with every opaque function body left out, which is what an importer's
   * typecheck reads of the file.
   */
  readonly surface: readonly string[];
  /**
   * The token stream, a shebang left out, with each line break that decides where a statement ends
   * marked on the token it precedes.
   */
  readonly tokens: readonly string[];
}

/**
 * Defines the range of a function body an importer's typecheck cannot see into, because the
 * function's type is written out.
 */
interface BodySpan {
  readonly end: number;
  readonly start: number;
}

interface SourceText {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines a parsed file's diagnostics reduced to the one fact this module reads: how many there
 * are.
 *
 * The diagnostics are not on the public `SourceFile` type, so they are read by name and validated
 * rather than asserted. Counting through the schema is what keeps the absent case from being a
 * branch of its own: a build of TypeScript that stops carrying them parses as absent, an absent
 * count is not zero, and the file resolves to `code`, the direction every undecidable case in this
 * module takes.
 */
const DiagnosticCount = z.array(z.unknown()).transform(entries => entries.length);

/**
 * Reports whether a parse produced diagnostics, or could not be asked.
 *
 * @param {ts.SourceFile} source The parsed file.
 *
 * @returns {boolean} Whether the parse failed.
 */
const parseFailed = (source: ts.SourceFile): boolean =>
  DiagnosticCount.safeParse(Reflect.get(source, 'parseDiagnostics')).data !== 0;

/**
 * Answers whether a function's type is written out, so that nothing inside its body can move it.
 *
 * An annotated return type fixes the signature whatever the body returns, and so does an annotation
 * on the variable a function expression initializes. A constructor and a setter have no return type
 * to infer. Every other function takes its return type from its body, so an edit inside one can
 * change what an importer sees and the body stays part of the surface.
 *
 * @param {ts.SignatureDeclaration} node The function-like node.
 *
 * @returns {boolean} Whether the body is invisible to an importer's typecheck.
 */
const hasWrittenType = (node: ts.SignatureDeclaration): boolean =>
  node.type !== undefined ||
  ts.isConstructorDeclaration(node) ||
  ts.isSetAccessorDeclaration(node) ||
  (ts.isVariableDeclaration(node.parent) && node.parent.type !== undefined);

/**
 * Finds the body an importer's typecheck cannot see into, where a node has one.
 *
 * @param {ts.Node} node The node to inspect.
 *
 * @returns {ts.Node | undefined} The opaque body, or undefined where the node has none.
 */
const opaqueBodyOf = (node: ts.Node): ts.Node | undefined =>
  ts.isFunctionLike(node) && hasWrittenType(node) && 'body' in node ? node.body : undefined;

/**
 * Lists the opaque function bodies within a node, its own included, which the surface leaves out.
 *
 * @param {ts.Node} node The node to search.
 * @param {ts.SourceFile} source The parsed file the node belongs to.
 *
 * @returns {BodySpan[]} Each opaque body's range, in source order.
 */
const opaqueBodiesOf = (node: ts.Node, source: ts.SourceFile): BodySpan[] => {
  const body = opaqueBodyOf(node);
  return [
    ...(body === undefined ? [] : [{ end: body.end, start: body.getStart(source) }]),
    ...node
      .getChildren(source)
      .flatMap(child => (child === body ? [] : opaqueBodiesOf(child, source))),
  ];
};

/**
 * Reads a file's token stream and its anchored comments, with the scanner guided by the parse.
 *
 * A scanner run over raw text reads the `//` inside a regular expression literal as a line comment
 * and swallows the rest of the line, so a change after such a literal lands inside what the scanner
 * called a comment and two genuinely different files produce one token stream. The parse marks
 * where every literal begins and ends, so the scanner reads each one whole.
 *
 * A line break that decides where a statement ends is marked in the stream. A shebang is dropped,
 * because no typecheck or suite reads one, and the surface leaves out every opaque function body.
 *
 * @param {SourceText} source The file's path and contents.
 *
 * @returns {SourceSignature | null} The signature, or null where the text does not parse.
 */
const signatureOf = ({ path, text }: SourceText): null | SourceSignature => {
  const parsed = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  if (parseFailed(parsed)) {
    return null;
  }
  const tokens = SourceTokens.ofFile(parsed);
  const shebangs = tokens.code.at(0)?.kind === ts.SyntaxKind.ShebangTrivia ? 1 : 0;
  const bodies = opaqueBodiesOf(parsed, parsed);
  const entries = tokens.code
    .map((token, index) => {
      const breaksStatement = token.lineBreak && tokens.isLineSensitive(index);
      return {
        isOpaque: bodies.some(body => body.start <= token.start && token.start < body.end),
        text: `${breaksStatement ? '\n' : ''}${token.kind}:${token.text}`,
      };
    })
    .slice(shebangs);
  return {
    comments: tokens.comments.map(comment => ({ ...comment, anchor: comment.anchor - shebangs })),
    surface: entries.flatMap(entry => (entry.isOpaque ? [] : [entry.text])),
    tokens: entries.map(entry => entry.text),
  };
};

/**
 * Renders a sequence of strings as one string no other sequence can produce.
 *
 * Each entry carries its own length, so the encoding stays unambiguous whatever the entries hold. A
 * separator character would otherwise make `['a:b']` and `['a', 'b']` compare equal, and a token
 * stream holds string literals, which can hold any character a separator could.
 *
 * @param {readonly string[]} entries The sequence to render.
 *
 * @returns {string} The rendered sequence.
 */
const joined = (entries: readonly string[]): string =>
  entries.map(entry => `${entry.length}:${entry}`).join('');

const anchoredTexts = (comments: readonly SourceComment[]): string[] =>
  comments.map(
    comment => `${comment.anchor}:${comment.trailing ? 'trailing:' : ''}${comment.text}`,
  );

const tokenText = (signature: SourceSignature): string => joined(signature.tokens);

const surfaceText = (signature: SourceSignature): string => joined(signature.surface);

const pragmaText = (signature: SourceSignature): string =>
  joined(
    anchoredTexts(
      signature.comments.filter(comment =>
        PragmaPatterns.some(pattern => pattern.test(comment.text)),
      ),
    ),
  );

const docBlockText = (signature: SourceSignature): string =>
  joined(anchoredTexts(signature.comments.filter(comment => comment.text.startsWith('/**'))));

/**
 * Defines one file's change, as the two texts the classification compares.
 *
 * Either side is null where the file has no such version (an added file has no `before`, a deleted
 * one has no `after`), and the caller owns reading them, which keeps the choice of what to compare
 * against, `HEAD` or a branch's base, outside this module.
 */
export interface ChangedText {
  readonly after: null | string;
  readonly before: null | string;
  readonly path: string;
}

/**
 * Answers whether a path is one the classifier can narrow at all.
 *
 * Classifying one file costs its caller two blob reads, and those are wasted wherever the answer is
 * fixed in advance: an extension the parser does not read resolves to `code` whatever the two texts
 * hold. A caller with a whole changed set to judge asks this first and pays only for the rest.
 *
 * @param {string} path The file's path.
 *
 * @returns {boolean} Whether {@link classifyChange} can return anything but `code` for it.
 */
export const isClassifiable = (path: string): boolean => {
  const extension = extname(path);
  return (
    DottedTypeScriptExtensions.includes(extension) || DottedJavaScriptExtensions.includes(extension)
  );
};

/**
 * Classifies what a file's change reached.
 *
 * Every case the comparison cannot decide resolves to `code`: a file added or deleted, an extension
 * the parser does not read, a text that does not parse. A check that runs when it need not have
 * costs minutes, and one skipped that should have run is silent, so the undecidable direction is
 * the one that runs the check.
 *
 * @param {ChangedText} change The file's path and the two texts to compare.
 */
export const classifyChange = ({ after, before, path }: ChangedText): ContentClass => {
  if (after === null || before === null) {
    return 'code';
  }
  if (!isClassifiable(path)) {
    return 'code';
  }
  const readsDocBlocks = DottedJavaScriptExtensions.includes(extname(path));
  const first = signatureOf({ path, text: before });
  const second = signatureOf({ path, text: after });
  if (first === null || second === null) {
    return 'code';
  }
  if (tokenText(first) !== tokenText(second)) {
    return !readsDocBlocks && surfaceText(first) === surfaceText(second) ? 'body' : 'code';
  }
  if (pragmaText(first) !== pragmaText(second)) {
    return 'code';
  }
  if (readsDocBlocks && docBlockText(first) !== docBlockText(second)) {
    return 'code';
  }
  return 'comment';
};

const ReachByClass = {
  body: 'runtime',
  code: 'full',
  comment: 'none',
} as const satisfies Record<ContentClass, ChangeReach>;

/**
 * Defines the file names a test runner collects as a suite.
 *
 * No workspace imports another's spec, so a spec reaches its owner and nothing downstream however
 * it changed, added and deleted included, since no import anywhere resolves to one.
 */
const SpecPathPattern = /\.(?:spec|test)\.[cm]?[jt]sx?$/;

const hasOwnerReach = (path: string): boolean => OwnerReachExtensions.includes(extname(path));

/**
 * Answers whether a path's change can reach anything short of `full`.
 *
 * Judging one file costs its caller two blob reads, and a caller with a whole changed set asks this
 * first so that it pays them only where the answer is not fixed in advance.
 *
 * @param {string} path The file's path.
 *
 * @returns {boolean} Whether {@link reachOfChange} can return anything but `full` for it.
 */
export const isReachNarrowable = (path: string): boolean =>
  isClassifiable(path) || hasOwnerReach(path) || SpecPathPattern.test(path);

/**
 * Answers how far a file's change can be observed.
 *
 * A file added or deleted has `full` reach whatever its extension, a spec excepted: a path that
 * appears or disappears changes what an import resolves to, and an ambient wildcard declaration
 * hides a missing stylesheet or image from every typecheck.
 *
 * @param {ChangedText} change The file's path and the two texts to compare.
 */
export const reachOfChange = (change: ChangedText): ChangeReach => {
  if (SpecPathPattern.test(change.path)) {
    return classifyChange(change) === 'comment' ? 'none' : 'owner-only';
  }
  if (change.after === null || change.before === null) {
    return 'full';
  }
  return hasOwnerReach(change.path) ? 'owner-only' : ReachByClass[classifyChange(change)];
};

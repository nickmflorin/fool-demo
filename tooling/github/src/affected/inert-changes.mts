import { extname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import { filesAtRevisions } from '../git/revisions.mts';
import { git, gitOrNull, linesOf } from '../git/runner.mts';

const DocumentationExtensions: ReadonlySet<string> = new Set(['.md']);

const TypeScriptExtensions: ReadonlySet<string> = new Set(['.cts', '.mts', '.ts']);

const JavaScriptExtensions: ReadonlySet<string> = new Set(['.cjs', '.js', '.mjs']);

const MostClassifiedSources = 150;

/**
 * Defines the comment patterns that act as compiler directives: the `@ts-` comments, `@jsx` and a
 * triple-slash line.
 *
 * A directive changes how the compiler checks a file, so editing one can change what a dependent's
 * typecheck reports though no code moved.
 */
const CompilerDirective = /@ts-(?:check|nocheck|ignore|expect-error)|@jsx|^\/\/\/\s*</;

/**
 * Defines the characters ECMAScript treats as line terminators, U+2028 and U+2029 included.
 *
 * A line break can end a statement, so an edit that adds or removes one is not a comment-only edit.
 */
const LineTerminator = /[\n\r\p{Zl}\p{Zp}]/u;

const Whitespace = /\s/;

const WordCharacter = /[\p{ID_Continue}$]/u;

/**
 * Defines the keywords after which a slash begins a regular expression literal rather than a
 * division, because each expects an operand next.
 */
const RegexKeywords: ReadonlySet<string> = new Set([
  'await',
  'case',
  'delete',
  'do',
  'else',
  'in',
  'instanceof',
  'new',
  'of',
  'return',
  'throw',
  'typeof',
  'void',
  'yield',
]);

/**
 * Defines the tokens after which a slash can be either a division or the start of a regular
 * expression literal.
 *
 * Both readings are valid after these, as in `(a) / b` and `if (a) /x/.test(b)`, and only a parser
 * tells them apart.
 */
const AmbiguousBeforeSlash: ReadonlySet<string> = new Set([')', '++', '--', '}']);

/**
 * Defines the text of one file on each side of a change, null where the file is absent on that
 * side.
 */
export interface FileChangeTexts {
  readonly after: null | string;
  readonly before: null | string;
  readonly path: string;
}

/**
 * Defines the diff {@link inertFilesBetween} classifies: the revisions to compare and the checkout
 * to read them from.
 */
export interface InertFilesQuery {
  readonly base: string;
  readonly cwd: string;
  readonly head: string;
}

type PreviousToken =
  | {
      /**
       * Whether the word follows a dot, which makes a keyword a property name, so a slash after it
       * is a division.
       */
      readonly afterDot: boolean;
      readonly kind: 'word';
      readonly text: string;
    }
  | { readonly afterDot?: never; readonly kind: 'literal' | 'start'; readonly text?: never }
  | { readonly afterDot?: never; readonly kind: 'punctuator'; readonly text: string };

type SlashMeaning = 'ambiguous' | 'division' | 'regex';

interface TemplateEnd {
  readonly closed: boolean;
  readonly end: number;
}

interface StrippedSource {
  readonly code: string;
  readonly significant: readonly string[];
}

const isLineTerminator = (character: string): boolean =>
  character !== '' && LineTerminator.test(character);

export const isDocumentationPath = (path: string): boolean =>
  DocumentationExtensions.has(extname(path));

const isJavaScriptPath = (path: string): boolean => JavaScriptExtensions.has(extname(path));

/**
 * Checks whether a path is a TypeScript or JavaScript source this module can classify.
 *
 * The JSX extensions are left out, because JSX text can contain `//`, which a scanner without a
 * parser cannot tell apart from a comment.
 */
const isClassifiableSource = (path: string): boolean =>
  TypeScriptExtensions.has(extname(path)) || isJavaScriptPath(path);

const lineEndFrom = (text: string, start: number): number => {
  let index = start;
  while (index < text.length && !isLineTerminator(text.charAt(index))) {
    index += 1;
  }
  return index;
};

const stringEndFrom = (text: string, start: number): null | number => {
  const quote = text.charAt(start);
  let index = start + 1;
  while (index < text.length) {
    const character = text.charAt(index);
    if (character === '\\') {
      index += text.startsWith('\r\n', index + 1) ? 3 : 2;
    } else if (character === quote) {
      return index + 1;
    } else if (character === '\n' || character === '\r') {
      return null;
    } else {
      index += 1;
    }
  }
  return null;
};

const templateEndFrom = (text: string, start: number): null | TemplateEnd => {
  let index = start;
  while (index < text.length) {
    const character = text.charAt(index);
    if (character === '\\') {
      index += 2;
    } else if (character === '`') {
      return { closed: true, end: index + 1 };
    } else if (character === '$' && text.charAt(index + 1) === '{') {
      return { closed: false, end: index + 2 };
    } else {
      index += 1;
    }
  }
  return null;
};

const regexEndFrom = (text: string, start: number): null | number => {
  let index = start + 1;
  let inClass = false;
  while (index < text.length && !isLineTerminator(text.charAt(index))) {
    const character = text.charAt(index);
    if (character === '\\') {
      index += 2;
    } else if (character === '/' && !inClass) {
      index += 1;
      while (index < text.length && WordCharacter.test(text.charAt(index))) {
        index += 1;
      }
      return index;
    } else {
      inClass = character === '[' || (inClass && character !== ']');
      index += 1;
    }
  }
  return null;
};

const slashMeaningAfter = (previous: PreviousToken): SlashMeaning => {
  switch (previous.kind) {
    case 'literal':
      return 'division';
    case 'punctuator':
      if (AmbiguousBeforeSlash.has(previous.text)) {
        return 'ambiguous';
      }
      return previous.text === ']' ? 'division' : 'regex';
    case 'start':
      return 'regex';
    case 'word':
      return !previous.afterDot && RegexKeywords.has(previous.text) ? 'regex' : 'division';
  }
};

const stripComments = (
  text: string,
  isSignificant: (comment: string) => boolean,
): null | StrippedSource => {
  let code = '';
  const significant: string[] = [];
  const templateDepths: number[] = [];
  let previous: PreviousToken = { kind: 'start' };
  let index = 0;

  const emitSpace = (): void => {
    if (code !== '' && !code.endsWith(' ') && !code.endsWith('\n')) {
      code += ' ';
    }
  };

  const emitBreak = (): void => {
    if (code.endsWith(' ')) {
      code = code.slice(0, -1);
    }
    if (code !== '' && !code.endsWith('\n')) {
      code += '\n';
    }
  };

  const recordComment = (comment: string): void => {
    if (isSignificant(comment)) {
      significant.push(`${code.endsWith(' ') ? code.length - 1 : code.length}:${comment}`);
    }
  };

  const emitTemplate = (from: number): boolean => {
    const template = templateEndFrom(text, from + 1);
    if (template === null) {
      return false;
    }
    code += text.slice(from, template.end);
    index = template.end;
    if (template.closed) {
      previous = { kind: 'literal' };
    } else {
      templateDepths.push(0);
      previous = { kind: 'punctuator', text: '{' };
    }
    return true;
  };

  const emitSlash = (): boolean => {
    switch (slashMeaningAfter(previous)) {
      case 'ambiguous':
        return false;
      case 'division':
        code += '/';
        index += 1;
        previous = { kind: 'punctuator', text: '/' };
        return true;
      case 'regex': {
        const end = regexEndFrom(text, index);
        if (end === null) {
          return false;
        }
        code += text.slice(index, end);
        index = end;
        previous = { kind: 'literal' };
        return true;
      }
    }
  };

  const emitPunctuator = (character: string): void => {
    const depth = templateDepths.at(-1);
    if (depth !== undefined && character === '{') {
      templateDepths[templateDepths.length - 1] = depth + 1;
    } else if (depth !== undefined && character === '}') {
      templateDepths[templateDepths.length - 1] = depth - 1;
    }
    const doubled =
      (character === '+' || character === '-') &&
      previous.kind === 'punctuator' &&
      previous.text === character;
    code += character;
    index += 1;
    previous = { kind: 'punctuator', text: doubled ? `${character}${character}` : character };
  };

  const emitWord = (): void => {
    let end = index + 1;
    while (end < text.length && WordCharacter.test(text.charAt(end))) {
      end += 1;
    }
    const word = text.slice(index, end);
    code += word;
    index = end;
    previous = {
      afterDot: previous.kind === 'punctuator' && previous.text === '.',
      kind: 'word',
      text: word,
    };
  };

  if (text.startsWith('#!')) {
    index = lineEndFrom(text, 0);
    code = text.slice(0, index);
  }

  while (index < text.length) {
    const character = text.charAt(index);
    const next = text.charAt(index + 1);

    if (isLineTerminator(character)) {
      emitBreak();
      index += 1;
    } else if (Whitespace.test(character)) {
      emitSpace();
      index += 1;
    } else if (character === '/' && next === '/') {
      const end = lineEndFrom(text, index);
      recordComment(text.slice(index, end));
      emitSpace();
      index = end;
    } else if (character === '/' && next === '*') {
      const close = text.indexOf('*/', index + 2);
      if (close === -1) {
        return null;
      }
      const comment = text.slice(index, close + 2);
      recordComment(comment);
      if (LineTerminator.test(comment)) {
        emitBreak();
      } else {
        emitSpace();
      }
      index = close + 2;
    } else if (character === '/') {
      if (!emitSlash()) {
        return null;
      }
    } else if (character === '"' || character === "'") {
      const end = stringEndFrom(text, index);
      if (end === null) {
        return null;
      }
      code += text.slice(index, end);
      index = end;
      previous = { kind: 'literal' };
    } else if (character === '`' || (character === '}' && templateDepths.at(-1) === 0)) {
      if (character === '}') {
        templateDepths.pop();
      }
      if (!emitTemplate(index)) {
        return null;
      }
    } else if (WordCharacter.test(character)) {
      emitWord();
    } else {
      emitPunctuator(character);
    }
  }
  if (templateDepths.length > 0) {
    return null;
  }
  emitBreak();
  return { code, significant };
};

/**
 * Checks whether an edit to one file leaves the program built from it unchanged: any edit to a
 * Markdown document, and an edit to a TypeScript or JavaScript source that changes only comments,
 * and whitespace within an existing gap or a line break.
 *
 * A compiler directive counts as code, as does a `/**` block in a JavaScript file. A file that is
 * added, deleted, of another extension or that the scanner cannot read to its end is never inert.
 */
export const isInertChange = ({ after, before, path }: FileChangeTexts): boolean => {
  if (after === null || before === null) {
    return false;
  }
  if (isDocumentationPath(path)) {
    return true;
  }
  if (!isClassifiableSource(path)) {
    return false;
  }
  const readsDocBlocks = isJavaScriptPath(path);

  /**
   * Defines whether a comment can change what the compiler sees.
   *
   * Under `checkJs`, TypeScript reads types from a `/**` block in a JavaScript file, so editing one
   * changes what a dependent's typecheck reports.
   */
  const isSignificant = (comment: string): boolean =>
    CompilerDirective.test(comment) || (readsDocBlocks && comment.startsWith('/**'));

  const first = stripComments(before, isSignificant);
  const second = stripComments(after, isSignificant);
  return (
    first !== null &&
    second !== null &&
    first.code === second.code &&
    isDeepStrictEqual(first.significant, second.significant)
  );
};

/**
 * Lists the files among `files` whose change between two revisions is inert, as
 * {@link isInertChange} judges it.
 *
 * Only a file modified between the revisions is classified, and a change to more sources than a
 * fixed ceiling classifies only its Markdown documents.
 */
export const inertFilesBetween = (
  files: readonly string[],
  { base, cwd, head }: InertFilesQuery,
): Set<string> => {
  if (!files.some(file => isDocumentationPath(file) || isClassifiableSource(file))) {
    return new Set();
  }
  const modified = new Set(
    linesOf(git(['diff', '--no-renames', '--name-only', '--diff-filter=M', base, head], { cwd })),
  );
  const documents = files.filter(file => isDocumentationPath(file) && modified.has(file));
  const sources = files.filter(file => isClassifiableSource(file) && modified.has(file));
  if (sources.length === 0 || sources.length > MostClassifiedSources) {
    return new Set(documents);
  }
  gitOrNull(['diff', '--no-renames', '--numstat', base, head, '--', ...sources], { cwd });
  const texts = new Map(
    filesAtRevisions(
      cwd,
      sources.flatMap(path => [
        { path, revision: base },
        { path, revision: head },
      ]),
    ).map(file => [`${file.revision}:${file.path}`, file.content]),
  );
  return new Set([
    ...documents,
    ...sources.filter(path =>
      isInertChange({
        after: texts.get(`${head}:${path}`) ?? null,
        before: texts.get(`${base}:${path}`) ?? null,
        path,
      }),
    ),
  ]);
};

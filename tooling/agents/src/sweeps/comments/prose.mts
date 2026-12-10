import { isDirective } from './queues.mts';

/**
 * Defines the kinds of paragraph a comment's body divides into.
 */
export type ParagraphKind = 'list' | 'prose';

/**
 * Defines one paragraph of a comment's body, with its wrapped lines joined into one.
 */
export interface ProseParagraph {
  readonly kind: ParagraphKind;
  readonly text: string;
}

/**
 * Defines the options that choose which paragraphs of a comment's body are read.
 */
export interface ParagraphOptions {
  readonly lists?: boolean;
}

type LineRole = 'fence' | 'list' | 'prose' | 'tag';

interface CommentBody {
  readonly doc: boolean;
  readonly lines: readonly string[];
}

const BlockOpenPattern = /^\/\*\*?/;
const BlockClosePattern = /\*\/$/;
const DocGutterPattern = /^\s*\*\s?/;
const StarredLinePattern = /^\s*\*/;
const LineMarkerPattern = /^\s*(?:\/\/|#)/;
const OneSpacePattern = /^ /;
const FencePattern = /^\s*(?:```|~~~)/;
const TagPattern = /^\s*@\w/;
const ListItemPattern = /^\s*(?:[-*+]|\d+[.)])\s/;
const AbbreviationPattern = /(?:^|[\s(])(?:e\.g|i\.e|vs)\.$/i;
const WordCharacterPattern = /[\p{L}\p{N}]/u;
const QuoteOpenerContextPattern = /[\s([]/;

const SentenceEndings: ReadonlySet<string> = new Set(['!', '.', '?']);
const QuoteClosers: Readonly<Record<string, string>> = { '"': '"', "'": "'", '‘': '’', '“': '”' };

const leadingWidth = (line: string): number => line.length - line.trimStart().length;

const dedent = (lines: readonly string[]): string[] => {
  const indents = lines.filter(line => line.trim() !== '').map(leadingWidth);
  const strip = indents.length > 0 ? Math.min(...indents) : 0;
  return lines.map(line => line.slice(Math.min(strip, leadingWidth(line))));
};

const bodyLinesOf = (text: string): CommentBody => {
  const trimmed = text.trim();
  if (!trimmed.startsWith('/*')) {
    return {
      doc: false,
      lines: trimmed
        .split('\n')
        .map(line =>
          isDirective(line.trimStart())
            ? ''
            : line.replace(LineMarkerPattern, '').replace(OneSpacePattern, '').trimEnd(),
        ),
    };
  }
  const doc = trimmed.startsWith('/**');
  const [first, ...rest] = trimmed
    .replace(BlockOpenPattern, '')
    .replace(BlockClosePattern, '')
    .split('\n');
  const starred =
    rest.length > 0 &&
    rest.filter(line => line.trim() !== '').every(line => StarredLinePattern.test(line));
  const restLines = starred ? rest.map(line => line.replace(DocGutterPattern, '')) : dedent(rest);
  return { doc, lines: [first.trim(), ...restLines].map(line => line.trimEnd()) };
};

const paragraphsOfBody = (
  { doc, lines }: CommentBody,
  { lists = false }: ParagraphOptions,
): ProseParagraph[] => {
  const paragraphs: ProseParagraph[] = [];
  let current: string[] = [];
  let role: LineRole = 'prose';
  let listIndent = 0;

  const close = (): void => {
    if (current.length > 0) {
      paragraphs.push({ kind: role === 'list' ? 'list' : 'prose', text: current.join(' ') });
    }
    current = [];
  };

  for (const line of lines) {
    if (role === 'tag') {
      break;
    }
    if (role === 'fence') {
      if (FencePattern.test(line)) {
        role = 'prose';
      }
      continue;
    }
    if (FencePattern.test(line)) {
      close();
      role = 'fence';
      continue;
    }
    if (line.trim() === '') {
      close();
      continue;
    }
    if (doc && TagPattern.test(line)) {
      close();
      role = 'tag';
      continue;
    }
    if (ListItemPattern.test(line)) {
      close();
      role = 'list';
      listIndent = leadingWidth(line);
      if (lists) {
        current.push(line.replace(ListItemPattern, '').trim());
      }
      continue;
    }
    if (role === 'list' && leadingWidth(line) > listIndent) {
      if (lists) {
        current.push(line.trim());
      }
      continue;
    }
    if (role === 'list') {
      close();
    }
    role = 'prose';
    current.push(line.trim());
  }
  close();
  return paragraphs;
};

/**
 * Splits a comment's text into its paragraphs, leaving out directives, fenced code, everything from
 * a JSDoc block's first tag on, and list items unless {@link ParagraphOptions} keeps them.
 */
export const proseParagraphsOf = (text: string, options: ParagraphOptions = {}): ProseParagraph[] =>
  paragraphsOfBody(bodyLinesOf(text), options);

const opensQuote = (paragraph: string, position: number): boolean => {
  const previous = position === 0 ? ' ' : paragraph[position - 1];
  const next = paragraph.at(position + 1) ?? ' ';
  return QuoteOpenerContextPattern.test(previous) && next !== ' ';
};

const closesQuote = (paragraph: string, position: number): boolean => {
  const character = paragraph[position];
  if (character !== "'" && character !== '’') {
    return true;
  }
  return !WordCharacterPattern.test(paragraph.at(position + 1) ?? ' ');
};

const sentenceBoundariesOf = (paragraph: string): number[] => {
  const boundaries: number[] = [];
  let inCode = false;
  let closer: null | string = null;
  for (let position = 0; position < paragraph.length; position++) {
    const character = paragraph[position];
    if (closer === null && character === '`') {
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      continue;
    }
    if (closer !== null) {
      if (character === closer && closesQuote(paragraph, position)) {
        closer = null;
      }
      continue;
    }
    if (Object.hasOwn(QuoteClosers, character) && opensQuote(paragraph, position)) {
      closer = QuoteClosers[character];
      continue;
    }
    if (
      SentenceEndings.has(character) &&
      paragraph.at(position + 1) === ' ' &&
      !AbbreviationPattern.test(paragraph.slice(0, position + 1))
    ) {
      boundaries.push(position + 1);
    }
  }
  return boundaries;
};

/**
 * Splits a paragraph into its sentences.
 *
 * A period, a question mark or an exclamation mark ends no sentence inside backticks or quotes, and
 * a period ends none after `e.g.`, `i.e.` or `vs.`.
 */
export const sentencesOf = (paragraph: string): string[] => {
  const cuts = [0, ...sentenceBoundariesOf(paragraph), paragraph.length];
  return cuts
    .slice(0, -1)
    .map((cut, index) => paragraph.slice(cut, cuts[index + 1]).trim())
    .filter(sentence => sentence !== '');
};

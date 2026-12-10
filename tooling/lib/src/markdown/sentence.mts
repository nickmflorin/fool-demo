const AbbreviationPattern = /(?:^|[\s(])(?:e\.g|i\.e|vs)\.$/i;

const WordCharacterPattern = /[\p{L}\p{N}]/u;

const QuoteOpenerContextPattern = /[\s([]/;

const WhitespaceRun = /\s+/g;

const SentenceEndings: ReadonlySet<string> = new Set(['!', '.', '?']);

const QuoteClosers: Readonly<Partial<Record<string, string>>> = {
  '"': '"',
  "'": "'",
  '‘': '’',
  '“': '”',
};

/**
 * Collapses each run of whitespace in a text to a single space and trims the result.
 */
export const collapsed = (text: string): string => text.replace(WhitespaceRun, ' ').trim();

const opensQuote = (text: string, position: number): boolean => {
  const next = text.charAt(position + 1);
  return (
    (position === 0 || QuoteOpenerContextPattern.test(text.charAt(position - 1))) &&
    next !== ' ' &&
    next !== ''
  );
};

const closesQuote = (text: string, position: number): boolean =>
  !["'", '’'].includes(text.charAt(position)) ||
  !WordCharacterPattern.test(text.charAt(position + 1));

const firstBoundaryOf = (text: string): number => {
  let isInCode = false;
  let closer: null | string = null;
  for (const [position, character] of text.split('').entries()) {
    const expectedCloser = QuoteClosers[character];
    if (closer === null && character === '`') {
      isInCode = !isInCode;
    } else if (isInCode) {
      continue;
    } else if (closer !== null) {
      if (character === closer && closesQuote(text, position)) {
        closer = null;
      }
    } else if (expectedCloser !== undefined && opensQuote(text, position)) {
      closer = expectedCloser;
    } else if (
      SentenceEndings.has(character) &&
      (text.at(position + 1) ?? ' ') === ' ' &&
      !AbbreviationPattern.test(text.slice(0, position + 1))
    ) {
      return position + 1;
    }
  }
  return text.length;
};

/**
 * Extracts the first sentence of a text after its whitespace is collapsed.
 *
 * A full stop inside a backtick span or a quoted passage, or one closing `e.g.`, `i.e.` or `vs.`,
 * does not end the sentence.
 */
export const firstSentenceOf = (text: string): string => {
  const flat = collapsed(text);
  return flat.slice(0, firstBoundaryOf(flat));
};

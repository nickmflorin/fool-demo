import type { IRuleFile } from '@tooling/monorepo/model';

/**
 * Defines the words whose count a rule's prose must not lower: each one is a constraint, an
 * exception or a mandate that a shorter version can drop without anyone noticing.
 */
export const IncompressibleWords = [
  'always',
  'except',
  'must',
  'never',
  'no',
  'not',
  'only',
  'unless',
] as const;

/**
 * Defines one word whose count is compared.
 */
export type IncompressibleWord = (typeof IncompressibleWords)[number];

/**
 * Defines what an agent acts on in one version of a rule.
 *
 * Each list holds a fact once, in the order it first appears.
 */
export interface RuleFacts {
  /**
   * The text inside every fenced code block, without its delimiters.
   */
  readonly fences: readonly string[];
  /**
   * The text of every markdown heading, which other pages link to by anchor.
   */
  readonly headings: readonly string[];
  /**
   * The content of every inline code span outside a fence: paths, commands, symbols and keys.
   */
  readonly identifiers: readonly string[];
  /**
   * The number of times each {@link IncompressibleWords} word appears in the prose.
   */
  readonly incompressible: Readonly<Record<IncompressibleWord, number>>;
  /**
   * Every standalone number token in the prose, a date or a decimal counting as one.
   */
  readonly numbers: readonly string[];
}

/**
 * Defines what the later version of a rule lost, each loss as the line a report prints for it.
 *
 * A lost fence is its first non-empty line, and a word whose count dropped reads `"never" 4 → 3`.
 */
export type RuleLosses = { readonly [K in keyof RuleFacts]: readonly string[] };

export const NoLosses: RuleLosses = {
  fences: [],
  headings: [],
  identifiers: [],
  incompressible: [],
  numbers: [],
};

const EmptyFenceLabel = '(empty fence)';

const LineBreak = /\r?\n/;

const ParagraphBreak = /\n[ \t]*\n/;

const HeadingLine = /^ {0,3}#{1,6}[ \t]+\S/;

const FenceMarker = /^(?:`{3,}|~{3,})/;

/**
 * Defines an inline code span: a run of backticks, the text, and a run of the same length.
 *
 * The lookarounds keep a longer run of backticks from closing a shorter one.
 */
const InlineCode = /(?<!`)(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g;

const ListMarker = /^[ \t]*\d+[.)][ \t]+/gm;

/**
 * Defines a standalone number: digits, optionally continued by `-`, `.`, `,`, `/` or `:` and more
 * digits, so `3.5` and `2026-10-10` are one token each.
 *
 * A digit inside a word, a version or an identifier such as `gpt-4` is not standalone.
 */
const NumberToken = /(?<![\w.-])\d+(?:[-.,/:]\d+)*(?!\w)/g;

interface FenceOpener {
  /**
   * The fence's delimiter character, a backtick or a tilde.
   */
  readonly character: string;
  /**
   * The columns the opening line is indented by, which every line inside it gives back.
   */
  readonly indent: number;
  readonly length: number;
}

const openerOf = (line: string): FenceOpener | null => {
  const trimmed = line.trimStart();
  const marker = FenceMarker.exec(trimmed)?.at(0);
  if (marker === undefined) {
    return null;
  }
  const character = marker.charAt(0);
  /* A backtick fence's info string holds no backtick: ```` ```x``` ```` is an inline span. */
  if (character === '`' && trimmed.slice(marker.length).includes('`')) {
    return null;
  }
  return { character, indent: line.length - trimmed.length, length: marker.length };
};

const closes = (opener: FenceOpener, line: string): boolean => {
  const trimmed = line.trim();
  return trimmed.length >= opener.length && trimmed.replaceAll(opener.character, '') === '';
};

const withoutIndent = (line: string, indent: number): string => {
  const leading = line.length - line.trimStart().length;
  return line.slice(Math.min(leading, indent));
};

interface SplitBody {
  readonly fences: string[];
  /**
   * The prose lines, with a blank line where each fence stood so a fence ends a paragraph.
   */
  readonly prose: string[];
}

const splitBody = (lines: readonly string[]): SplitBody => {
  const fences: string[] = [];
  const prose: string[] = [];
  let opener: FenceOpener | null = null;
  let inside: string[] = [];
  for (const line of lines) {
    if (opener === null) {
      opener = openerOf(line);
      if (opener === null) {
        prose.push(line);
      }
    } else if (closes(opener, line)) {
      fences.push(inside.join('\n'));
      prose.push('');
      inside = [];
      opener = null;
    } else {
      inside.push(withoutIndent(line, opener.indent));
    }
  }
  if (opener !== null) {
    fences.push(inside.join('\n'));
  }
  return { fences, prose };
};

const headingTextOf = (line: string): string =>
  line
    .trim()
    .replace(/^#{1,6}[ \t]+/, '')
    .replace(/[ \t]+#+$/, '')
    .trim();

interface SplitParagraph {
  /**
   * The paragraph with every code span replaced by a space.
   */
  readonly prose: string;
  readonly spans: string[];
}

const splitSpans = (paragraph: string): SplitParagraph => {
  const spans: string[] = [];
  const prose = paragraph.replace(InlineCode, (_span: string, _ticks: string, text: string) => {
    spans.push(text.replaceAll(/\s+/g, ' ').trim());
    return ' ';
  });
  return { prose, spans };
};

const uniqueOf = (values: readonly string[]): string[] => [...new Set(values)];

const countOf = (prose: string, word: IncompressibleWord): number =>
  prose.match(new RegExp(`\\b${word}\\b`, 'gi'))?.length ?? 0;

/**
 * Extracts what an agent acts on from one version of a rule's body.
 *
 * A numbered list's own markers are not numbers.
 *
 * @param {Pick<IRuleFile, 'body'>} rule The version of the rule whose body is read.
 *
 * @returns {RuleFacts} The facts, each held once.
 */
export const ruleFactsOf = (rule: Pick<IRuleFile, 'body'>): RuleFacts => {
  const split = splitBody(rule.body.split(LineBreak));
  const parts = split.prose.join('\n').split(ParagraphBreak).map(splitSpans);
  const prose = parts
    .map(part => part.prose)
    .join('\n\n')
    .replace(ListMarker, '');
  return {
    fences: uniqueOf(split.fences),
    headings: uniqueOf(split.prose.filter(line => HeadingLine.test(line)).map(headingTextOf)),
    identifiers: uniqueOf(parts.flatMap(part => part.spans)),
    incompressible: {
      always: countOf(prose, 'always'),
      except: countOf(prose, 'except'),
      must: countOf(prose, 'must'),
      never: countOf(prose, 'never'),
      no: countOf(prose, 'no'),
      not: countOf(prose, 'not'),
      only: countOf(prose, 'only'),
      unless: countOf(prose, 'unless'),
    },
    numbers: uniqueOf(prose.match(NumberToken) ?? []),
  };
};

const missingFrom = (before: readonly string[], after: readonly string[]): string[] => {
  const kept = new Set(after);
  return before.filter(fact => !kept.has(fact));
};

const firstLineOf = (fence: string): string =>
  fence
    .split('\n')
    .find(line => line.trim() !== '')
    ?.trim() ?? EmptyFenceLabel;

const droppedWords = (
  before: RuleFacts['incompressible'],
  after: RuleFacts['incompressible'],
): string[] =>
  IncompressibleWords.filter(word => after[word] < before[word]).map(
    word => `"${word}" ${String(before[word])} → ${String(after[word])}`,
  );

/**
 * Compares two versions of a rule's facts and lists what the later one lost.
 *
 * A fact counts as kept wherever it appears in the later version, so text that moved between
 * sections is not a loss, and a fence that was edited is one: its old text appears in no later
 * fence. A word whose count rose is not a loss.
 *
 * @param {RuleFacts} before The earlier version's facts.
 * @param {RuleFacts} after The later version's facts.
 *
 * @returns {RuleLosses} What the earlier version carried and the later one does not.
 */
export const lostFacts = (before: RuleFacts, after: RuleFacts): RuleLosses => ({
  fences: missingFrom(before.fences, after.fences).map(firstLineOf),
  headings: missingFrom(before.headings, after.headings),
  identifiers: missingFrom(before.identifiers, after.identifiers),
  incompressible: droppedWords(before.incompressible, after.incompressible),
  numbers: missingFrom(before.numbers, after.numbers),
});

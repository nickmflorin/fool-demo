import type { Run } from './sequence-runs.mts';

import { sequenceRunsOf } from './sequence-runs.mts';

/**
 * Defines the words whose addition or removal leaves what a comment claims unchanged.
 *
 * The words in {@link ReversingWords} are left out, because each one reverses or narrows the claim
 * it sits in. The words in {@link ClauseWords} are left out as well, so changing one of them costs
 * a word.
 */
export const ConnectiveWords: ReadonlySet<string> = new Set([
  'a',
  'about',
  'also',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'been',
  'being',
  'by',
  'did',
  'do',
  'does',
  'for',
  'had',
  'has',
  'have',
  'in',
  'is',
  'it',
  'its',
  'just',
  'of',
  'on',
  'or',
  'per',
  'plus',
  'really',
  'simply',
  'so',
  'such',
  'than',
  'that',
  'the',
  'their',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'to',
  'too',
  'very',
  'via',
  'was',
  'were',
  'which',
  'who',
  'whom',
  'whose',
  'with',
  'within',
]);

/**
 * Defines the words whose addition, removal or swap reverses or narrows what a comment claims, so
 * no edit that touches one is mild.
 */
export const ReversingWords: ReadonlySet<string> = new Set([
  'always',
  'but',
  'if',
  'never',
  'no',
  'not',
  'only',
  'without',
]);

/**
 * Defines the groups of connectives inside which one may be swapped for another at no cost, the
 * articles and the forms of `be` in every tense, since the swap leaves what a comment claims
 * unchanged.
 */
export const FreeSwapGroups: readonly (readonly string[])[] = [
  ['a', 'an', 'the'],
  ['are', 'be', 'been', 'being', 'is', 'was', 'were'],
];

/**
 * Defines the words that are not connectives and still do not separate two changed words in a
 * comment.
 *
 * Each one carries a claim's time, direction or modality, so an unchanged one sits inside the
 * clause it shares with a changed word rather than between two clauses.
 */
const ClauseWords: ReadonlySet<string> = new Set([
  'after',
  'before',
  'can',
  'could',
  'during',
  'from',
  'into',
  'may',
  'might',
  'must',
  'onto',
  'over',
  'should',
  'under',
  'will',
  'would',
]);

const Abbreviations: ReadonlySet<string> = new Set([
  'a.k.a.',
  'approx.',
  'cf.',
  'e.g.',
  'etc.',
  'i.e.',
  'vs.',
]);

const TrailingClosers = /[)\]}"'`”’»]+$/;

const LeadingOpeners = /^[^\w]+/;

const MaxTotalCost = 3;

const MaxHunkCost = 1;

const IdentifierShape = /^[A-Za-z_$][\w$]*$/;

const LeadingPunctuation = /^[^\w$@]+/;

const TrailingPunctuation = /[^\w$]+$/;

const SignBeforeDigit = /[-+~]$/;

const SentenceEnd = /[.!?:;]$/;

const SymbolOnly = /^[^\w\s$]+$/;

const CommentMarker = /^(?:\/\*\*?|\*\/|\/\/+|\*)$/;

const Digit = /\d/;

const StartsWithDigit = /^\d/;

const Whitespace = /\s+/;

export interface UnmatchedComments {
  readonly after: readonly string[];
  readonly before: readonly string[];
}

/**
 * Defines the identifiers the code of a file uses before a write and after it.
 */
export interface MildRewordingOptions {
  readonly afterIdentifiers: ReadonlySet<string>;
  readonly beforeIdentifiers: ReadonlySet<string>;
}

/**
 * Defines a comment's text with the path of containers and positions that leads to it, and whether
 * it trails code on its line, so a changed comment pairs only with one at the same place.
 */
export interface AnchoredText {
  readonly anchor: string;
  readonly text: string;
}

/**
 * Defines the anchored comments of a file before a write and after it, in the order they appear.
 */
export interface CommentSequences {
  readonly after: readonly AnchoredText[];
  readonly before: readonly AnchoredText[];
}

interface CommentPair {
  readonly after: string;
  readonly before: string;
}

interface Word {
  readonly endsSentence: boolean;
  readonly text: string;
}

interface Hunk {
  readonly added: readonly Word[];
  readonly removed: readonly Word[];
}

const isSentenceEnd = (token: string): boolean => {
  const bare = token.replace(TrailingClosers, '');
  return (
    SentenceEnd.test(bare) && !Abbreviations.has(bare.replace(LeadingOpeners, '').toLowerCase())
  );
};

const wordOf = (token: string): null | Word => {
  if (CommentMarker.test(token)) {
    return null;
  }
  if (SymbolOnly.test(token)) {
    return { endsSentence: isSentenceEnd(token), text: token };
  }
  const leading = LeadingPunctuation.exec(token)?.[0] ?? '';
  const rest = token.slice(leading.length).replace(TrailingPunctuation, '');
  if (leading.endsWith('{') && rest === '@link') {
    return null;
  }
  const sign = SignBeforeDigit.test(leading) && StartsWithDigit.test(rest) ? leading.slice(-1) : '';
  const text = leading.endsWith('{') && rest.startsWith('@') ? rest.slice(1) : `${sign}${rest}`;
  return text === '' ? null : { endsSentence: isSentenceEnd(token), text };
};

const wordsOf = (comment: string): Word[] =>
  comment.split(Whitespace).flatMap(token => {
    const word = wordOf(token);
    return word === null ? [] : [word];
  });

const textOf = (word: Word): string => word.text;

const isConnective = (word: string): boolean => ConnectiveWords.has(word.toLowerCase());

const isReversing = (word: string): boolean => ReversingWords.has(word.toLowerCase());

const isPinned = (word: string): boolean => Digit.test(word) || word.startsWith('@');

const substantiveCountOf = (words: readonly Word[]): number =>
  words.filter(word => !isConnective(word.text)).length;

const sentenceEndsOf = (words: readonly Word[]): number =>
  words.filter(word => word.endsSentence).length;

/**
 * Pairs each comment a write changes with the one it replaces, only where the two sit between the
 * same unchanged comments and carry the same {@link AnchoredText} anchor, and returns null where a
 * comment was added, removed or moved.
 */
export const pairedCommentsOf = ({ after, before }: CommentSequences): null | UnmatchedComments => {
  const gaps = sequenceRunsOf({ after, before }, { keyOf: comment => comment.text }).flatMap(run =>
    run.kind === 'gap' ? [run] : [],
  );
  const isAligned = gaps.every(
    gap =>
      gap.removed.length === gap.added.length &&
      gap.removed.every((comment, index) => comment.anchor === gap.added[index].anchor),
  );
  if (!isAligned) {
    return null;
  }
  return {
    after: gaps.flatMap(gap => gap.added.map(comment => comment.text)),
    before: gaps.flatMap(gap => gap.removed.map(comment => comment.text)),
  };
};

const costOf = (
  hunk: Hunk,
  { afterIdentifiers, beforeIdentifiers }: MildRewordingOptions,
): null | number => {
  const removed = hunk.removed.map(textOf);
  const added = hunk.added.map(textOf);
  if ([...removed, ...added].some(isReversing)) {
    return null;
  }
  const removedConnectives = removed.filter(isConnective);
  const addedConnectives = added.filter(isConnective);
  const freeSwaps = FreeSwapGroups.reduce(
    (total, group) =>
      total +
      Math.min(
        removedConnectives.filter(word => group.includes(word.toLowerCase())).length,
        addedConnectives.filter(word => group.includes(word.toLowerCase())).length,
      ),
    0,
  );
  const swaps = Math.min(removedConnectives.length, addedConnectives.length) - freeSwaps;
  const substantiveRemoved = removed.filter(word => !isConnective(word));
  const substantiveAdded = added.filter(word => !isConnective(word));
  const renamedFrom = substantiveRemoved.filter(
    word =>
      IdentifierShape.test(word) && beforeIdentifiers.has(word) && !afterIdentifiers.has(word),
  );
  const renamedTo = substantiveAdded.filter(
    word =>
      IdentifierShape.test(word) && afterIdentifiers.has(word) && !beforeIdentifiers.has(word),
  );
  const tied = Math.min(renamedFrom.length, renamedTo.length);
  const tiedWords = new Set([...renamedFrom.slice(0, tied), ...renamedTo.slice(0, tied)]);
  if (
    [...substantiveRemoved, ...substantiveAdded].some(
      word => !tiedWords.has(word) && isPinned(word),
    )
  ) {
    return null;
  }
  return Math.max(substantiveRemoved.length - tied, substantiveAdded.length - tied) + swaps;
};

const bagOf = (words: readonly Word[]): string =>
  words
    .map(word => word.text.toLowerCase())
    .toSorted()
    .join(' ');

const isReorder = (hunks: readonly Hunk[]): boolean => {
  const removed = bagOf(hunks.flatMap(hunk => hunk.removed));
  return (
    removed !== '' &&
    removed === bagOf(hunks.flatMap(hunk => hunk.added)) &&
    hunks.some(hunk => bagOf(hunk.removed) !== bagOf(hunk.added))
  );
};

const isSeparator = (word: string): boolean =>
  !isConnective(word) && !ClauseWords.has(word.toLowerCase());

const isDeletionOnly = (runs: readonly Run<Word>[]): boolean => {
  const gaps = runs.flatMap(run => (run.kind === 'gap' ? [run] : []));
  return gaps.every(gap => gap.added.length === 0) && gaps.some(gap => gap.removed.length > 0);
};

const pairCostOf = (pair: CommentPair, options: MildRewordingOptions): null | number => {
  const words = { after: wordsOf(pair.after), before: wordsOf(pair.before) };
  const runs = sequenceRunsOf(words, { keyOf: textOf });
  if (isDeletionOnly(runs) && sentenceEndsOf(words.after) <= sentenceEndsOf(words.before)) {
    return runs.some(
      run =>
        run.kind === 'gap' &&
        run.removed.some(word => isReversing(word.text) || isPinned(word.text)),
    )
      ? null
      : 0;
  }
  if (
    Math.abs(substantiveCountOf(words.after) - substantiveCountOf(words.before)) > MaxTotalCost ||
    sentenceEndsOf(words.after) > sentenceEndsOf(words.before)
  ) {
    return null;
  }
  if (isReorder(runs.flatMap(run => (run.kind === 'gap' ? [run] : [])))) {
    return null;
  }
  let total = 0;
  let isAfterCostly = false;
  let isSeparated = false;
  for (const run of runs) {
    if (run.kind === 'equal') {
      isSeparated ||= isSeparator(run.item.text);
      continue;
    }
    const cost = costOf(run, options);
    if (cost === null || cost > MaxHunkCost || (cost > 0 && isAfterCostly && !isSeparated)) {
      return null;
    }
    if (cost > 0) {
      total += cost;
      isAfterCostly = true;
      isSeparated = false;
    }
  }
  return total;
};

/**
 * Reports whether each comment a write adds rewords the one it replaces mildly: by a reflow, by
 * identifiers the code renames, by removing words alone, or by at most three changed words that no
 * clause joins, where a connective swapped for a different one costs a word unless both sit in one
 * group of {@link FreeSwapGroups}. A comment that only removes words costs none of the three,
 * however many it removes. A changed reversing word, number or tag name is never mild, a removed
 * one included, and neither are the same words reordered or an added clause, which ends more of the
 * comment's words in `.`, `!`, `?`, `;` or `:` than the comment it replaces did.
 */
export const isMildRewording = (
  { after, before }: UnmatchedComments,
  options: MildRewordingOptions,
): boolean => {
  if (before.length === 0 || before.length !== after.length) {
    return false;
  }
  let total = 0;
  for (const [index, comment] of before.entries()) {
    const cost = pairCostOf({ after: after[index], before: comment }, options);
    if (cost === null) {
      return false;
    }
    total += cost;
  }
  return total <= MaxTotalCost;
};

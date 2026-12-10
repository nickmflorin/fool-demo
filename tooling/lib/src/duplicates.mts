/**
 * Defines the kinds of match a duplicate search can report for an existing item.
 */
export const DuplicateKind = { Exact: 'exact', Near: 'near' } as const;

/**
 * Defines the kind one duplicate match carries, telling an equal title from a merely similar one.
 */
export type DuplicateKind = (typeof DuplicateKind)[keyof typeof DuplicateKind];

/**
 * Defines an item a duplicate search compares with others by its title alone.
 */
export interface TitledItem {
  readonly title: string;
}

/**
 * Defines an existing item whose title matched a candidate's, with how closely it matched.
 */
export interface DuplicateMatch<Item extends TitledItem> {
  readonly item: Item;
  readonly kind: DuplicateKind;
  readonly similarity: number;
}

/**
 * Defines a search of existing items for those whose titles duplicate a candidate's title.
 */
export interface FindDuplicateOptions<Item extends TitledItem> {
  readonly candidate: TitledItem;
  readonly existing: readonly Item[];
  readonly threshold: number;
}

/**
 * Defines the pair of strings a similarity score is computed between.
 */
export interface SimilarityOfOptions {
  readonly left: string;
  readonly right: string;
}

const NonAlphanumericRuns = /[^\p{L}\p{M}\p{N}]+/gu;

/**
 * Defines the ranges of the two character sequences that a matching pass has still to search.
 */
interface Span {
  readonly leftEnd: number;
  readonly leftStart: number;
  readonly rightEnd: number;
  readonly rightStart: number;
}

/**
 * Defines a run of characters both sequences share, located by where it starts in each.
 */
interface CharacterMatch {
  readonly leftStart: number;
  readonly rightStart: number;
  readonly size: number;
}

interface CharacterSequences {
  readonly left: readonly string[];
  readonly right: readonly string[];
}

interface LongestMatchOptions {
  readonly left: readonly string[];
  readonly positions: ReadonlyMap<string, readonly number[]>;
  readonly span: Span;
}

/**
 * Defines an existing item's match, paired with whether its normalized title equals the
 * candidate's.
 */
interface ScoredItem<Item extends TitledItem> {
  readonly isExact: boolean;
  readonly match: DuplicateMatch<Item>;
}

/**
 * Normalizes a title so that two titles differing only in case, punctuation or an ampersand
 * compare equal.
 */
export const normalizeTitle = (title: string): string =>
  title.toLowerCase().replaceAll('&', ' and ').replaceAll(NonAlphanumericRuns, ' ').trim();

const positionsByCharacter = (characters: readonly string[]): Map<string, number[]> => {
  const positions = new Map<string, number[]>();
  for (const [index, character] of characters.entries()) {
    const known = positions.get(character);
    if (known === undefined) {
      positions.set(character, [index]);
    } else {
      known.push(index);
    }
  }
  return positions;
};

const longestMatchOf = ({ left, positions, span }: LongestMatchOptions): CharacterMatch => {
  let best: CharacterMatch = { leftStart: span.leftStart, rightStart: span.rightStart, size: 0 };
  let previous = new Map<number, number>();
  for (const [offset, character] of left.slice(span.leftStart, span.leftEnd).entries()) {
    const leftIndex = span.leftStart + offset;
    const current = new Map<number, number>();
    for (const rightIndex of positions.get(character) ?? []) {
      if (rightIndex >= span.rightEnd) {
        break;
      }
      if (rightIndex >= span.rightStart) {
        const size = (previous.get(rightIndex - 1) ?? 0) + 1;
        current.set(rightIndex, size);
        if (size > best.size) {
          best = { leftStart: leftIndex - size + 1, rightStart: rightIndex - size + 1, size };
        }
      }
    }
    previous = current;
  }
  return best;
};

const matchingCharactersOf = ({ left, right }: CharacterSequences): number => {
  const positions = positionsByCharacter(right);
  const pending: Span[] = [
    { leftEnd: left.length, leftStart: 0, rightEnd: right.length, rightStart: 0 },
  ];
  let total = 0;
  for (let span = pending.pop(); span !== undefined; span = pending.pop()) {
    const match = longestMatchOf({ left, positions, span });
    if (match.size > 0) {
      total += match.size;
      const leftAfter = match.leftStart + match.size;
      const rightAfter = match.rightStart + match.size;
      if (span.leftStart < match.leftStart && span.rightStart < match.rightStart) {
        pending.push({
          leftEnd: match.leftStart,
          leftStart: span.leftStart,
          rightEnd: match.rightStart,
          rightStart: span.rightStart,
        });
      }
      if (leftAfter < span.leftEnd && rightAfter < span.rightEnd) {
        pending.push({
          leftEnd: span.leftEnd,
          leftStart: leftAfter,
          rightEnd: span.rightEnd,
          rightStart: rightAfter,
        });
      }
    }
  }
  return total;
};

const sequenceRatioOf = ({ left, right }: SimilarityOfOptions): number => {
  const leftCharacters = Array.from(left);
  const rightCharacters = Array.from(right);
  const length = leftCharacters.length + rightCharacters.length;
  if (length === 0) {
    return 1;
  }
  return (2 * matchingCharactersOf({ left: leftCharacters, right: rightCharacters })) / length;
};

const tokensOf = (normalized: string): Set<string> =>
  new Set(normalized.split(' ').filter(token => token.length > 0));

const jaccardOf = ({ left, right }: SimilarityOfOptions): number => {
  const leftTokens = tokensOf(left);
  const rightTokens = tokensOf(right);
  let shared = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      shared += 1;
    }
  }
  const union = leftTokens.size + rightTokens.size - shared;
  return union === 0 ? 0 : shared / union;
};

/**
 * Scores how alike two titles are once normalized, from 0 to 1, where equal titles score 1.
 */
export const similarityOf = ({ left, right }: SimilarityOfOptions): number => {
  const normalized = { left: normalizeTitle(left), right: normalizeTitle(right) };
  return Math.max(sequenceRatioOf(normalized), jaccardOf(normalized));
};

/**
 * Finds the existing items whose titles duplicate the candidate's, most similar first.
 *
 * An item is returned where its normalized title equals the candidate's, whatever the threshold,
 * or where its similarity reaches the threshold.
 */
export const nearMatches = <Item extends TitledItem>({
  candidate,
  existing,
  threshold,
}: FindDuplicateOptions<Item>): DuplicateMatch<Item>[] => {
  const candidateTitle = normalizeTitle(candidate.title);
  return existing
    .map((item): ScoredItem<Item> => {
      const isExact = normalizeTitle(item.title) === candidateTitle;
      return {
        isExact,
        match: {
          item,
          kind: isExact ? DuplicateKind.Exact : DuplicateKind.Near,
          similarity: isExact ? 1 : similarityOf({ left: candidate.title, right: item.title }),
        },
      };
    })
    .filter(scored => scored.isExact || scored.match.similarity >= threshold)
    .toSorted(
      (left, right) =>
        right.match.similarity - left.match.similarity ||
        Number(right.isExact) - Number(left.isExact),
    )
    .map(scored => scored.match);
};

/**
 * Finds the existing item that most closely duplicates the candidate's title, or null where none
 * does.
 */
export const findDuplicate = <Item extends TitledItem>(
  options: FindDuplicateOptions<Item>,
): DuplicateMatch<Item> | null => nearMatches(options).at(0) ?? null;

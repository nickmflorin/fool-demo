import type { Result } from '@tooling/lib/errors';

import type {
  IReAnchoringGit,
  NearerLineOptions,
  NearestReAddedLineOptions,
  NewLineOfOptions,
  ReAnchoringOptions,
  ReAnchorItem,
  ReAnchorScoring,
  RemovedTexts,
} from './types.mts';

import { ReAnchorMinMovedLineCharacters } from '../../../../config/pull-requests/re-anchoring.mts';
import { UnifiedDiff } from '../../unified-diff.mts';

import { ReAnchorScore } from './constants.mts';
import { ReAnchoringDiffError } from './errors.mts';

const WordCharacters = /[\p{L}\p{N}]/gu;

const isDistinctLine = (text: string): boolean =>
  (text.match(WordCharacters)?.length ?? 0) >= ReAnchorMinMovedLineCharacters;

const removedTextsOf = (diff: UnifiedDiff): RemovedTexts =>
  new Map(
    [...diff.removed].map(
      ([path, removed]) =>
        [
          path,
          new Map(
            removed.flatMap(({ line, text }) =>
              isDistinctLine(text) ? [[line, text] as const] : [],
            ),
          ),
        ] as const,
    ),
  );

const nearerLine = ({ anchor, candidate, nearest }: NearerLineOptions): number =>
  nearest === null || Math.abs(candidate - anchor) < Math.abs(nearest - anchor)
    ? candidate
    : nearest;

const nearestReAddedLine = (
  diff: UnifiedDiff,
  { item, removedText }: NearestReAddedLineOptions,
): null | number =>
  (diff.added.get(diff.renames.get(item.path) ?? item.path) ?? [])
    .filter(({ text }) => text === removedText)
    .reduce<
      null | number
    >((nearest, { line }) => nearerLine({ anchor: item.line, candidate: line, nearest }), null);

const newLineOf = (diff: UnifiedDiff, { item, removed }: NewLineOfOptions): null | number => {
  const mapped = diff.newLineOf(item.path, item.line);
  if (mapped !== null) {
    return mapped;
  }
  const removedText = removed.get(item.path)?.get(item.line);
  return removedText === undefined ? null : nearestReAddedLine(diff, { item, removedText });
};

const scorerOf = (diff: UnifiedDiff): ((item: ReAnchorItem) => ReAnchorScoring) => {
  const removed = removedTextsOf(diff);
  return item => {
    const line = newLineOf(diff, { item, removed });
    if (line === null) {
      return { key: item.key, score: ReAnchorScore.Outdated };
    }
    const path = diff.renames.get(item.path) ?? item.path;
    if (line === item.line) {
      return { key: item.key, path, score: ReAnchorScore.Holds };
    }
    return { key: item.key, line, path, score: ReAnchorScore.Moved };
  };
};

const anchoredFileIdOf = ({ headSha, path }: ReAnchorItem): string => `${headSha}:${path}`;

/**
 * Scores how each review anchor fares between two revisions of a pull request: whether it holds,
 * moved or is outdated.
 */
export class ReAnchoring {
  readonly #git: IReAnchoringGit;
  readonly #items: readonly ReAnchorItem[];

  private constructor({ git, items }: ReAnchoringOptions) {
    this.#git = git;
    this.#items = items;
  }

  #presentFileIds(): Set<string> {
    const files = new Map(
      this.#items.map(item => [anchoredFileIdOf(item), { path: item.path, ref: item.headSha }]),
    );
    return new Set(
      [...files].flatMap(([id, file]) => (this.#git.getFileTextAt(file) === null ? [] : [id])),
    );
  }

  public static of(options: ReAnchoringOptions): ReAnchoring {
    return new ReAnchoring(options);
  }

  /**
   * Scores each anchor between the head it was anchored at and the given head, refusing where a
   * diff between the two cannot be read.
   *
   * An anchor whose file cannot be read at its own head scores outdated rather than refusing.
   */
  public scoresAt(headSha: string): Result<ReAnchorScoring[], ReAnchoringDiffError> {
    const presentFileIds = this.#presentFileIds();
    const present = this.#items.filter(item => presentFileIds.has(anchoredFileIdOf(item)));
    const scorers = new Map<string, (item: ReAnchorItem) => ReAnchorScoring>();
    for (const from of new Set(present.map(item => item.headSha))) {
      const range = { from, to: headSha };
      const diff = this.#git.getUnifiedDiff(range);
      if (diff.error !== undefined) {
        return { error: new ReAnchoringDiffError({ cause: diff.error, range }) };
      }
      scorers.set(from, scorerOf(UnifiedDiff.of(diff.data)));
    }
    return {
      data: this.#items.map(item => {
        if (!presentFileIds.has(anchoredFileIdOf(item))) {
          return { key: item.key, score: ReAnchorScore.Outdated };
        }
        const scorer = scorers.get(item.headSha);
        /* istanbul ignore if -- unreachable by construction: a diff is read from the head of every
           anchor whose file is present there, or the scoring has already returned its error. */
        if (scorer === undefined) {
          throw new Error(`No diff was read from ${item.headSha} for the anchor ${item.key}.`);
        }
        return scorer(item);
      }),
    };
  }
}

import type { Result } from '@tooling/lib/errors';

import type { ReAnchorScore } from './constants.mts';
import type { RevisionFileOptions, RevisionRange } from '../../../rebase/types.mts';

/**
 * Defines one review anchor to score, on the right side of the diff it was formed against.
 *
 * A left-side anchor points at the base revision, which a diff between two heads does not map.
 */
export interface ReAnchorItem {
  /**
   * The commit the line and path are read at, since a line number and a path hold only at the
   * commit they were taken from.
   */
  readonly headSha: string;
  readonly key: string;
  readonly line: number;
  readonly path: string;
}

/**
 * Defines the score one anchor gets between two revisions, with its path at the later revision
 * where it still anchors, and its line there where it moved.
 */
export type ReAnchorScoring =
  | {
      readonly key: string;
      readonly line: number;
      readonly path: string;
      readonly score: typeof ReAnchorScore.Moved;
    }
  | {
      readonly key: string;
      readonly line?: never;
      readonly path: string;
      readonly score: typeof ReAnchorScore.Holds;
    }
  | {
      readonly key: string;
      readonly line?: never;
      readonly path?: never;
      readonly score: typeof ReAnchorScore.Outdated;
    };

/**
 * Defines the git reads that scoring review anchors needs.
 */
export interface IReAnchoringGit<E extends Error = Error> {
  getFileTextAt(options: RevisionFileOptions): null | string;
  getUnifiedDiff(range: RevisionRange): Result<string, E>;
}

/**
 * Defines the git client and the review anchors a {@link ReAnchoring} scores.
 */
export interface ReAnchoringOptions {
  readonly git: IReAnchoringGit;
  readonly items: readonly ReAnchorItem[];
}

/**
 * Defines the text of each line a diff removes, keyed by old path and then by old line number.
 */
export type RemovedTexts = ReadonlyMap<string, ReadonlyMap<number, string>>;

/**
 * Defines the anchor line, the candidate line and the nearest line found so far that a comparison
 * of nearness to the anchor takes.
 */
export interface NearerLineOptions {
  readonly anchor: number;
  readonly candidate: number;
  readonly nearest: null | number;
}

/**
 * Defines the anchor, and the text of its removed line, that a search for the nearest line
 * re-adding that text takes.
 */
export interface NearestReAddedLineOptions {
  readonly item: ReAnchorItem;
  readonly removedText: string;
}

/**
 * Defines the anchor, and the lines a diff removes, that finding the anchor's new line takes.
 */
export interface NewLineOfOptions {
  readonly item: ReAnchorItem;
  readonly removed: RemovedTexts;
}

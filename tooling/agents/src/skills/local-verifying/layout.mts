import type { DiffHunk } from '@tooling/github/git';

import { ScriptEquivalence } from '../../sweeps/index.mts';

/**
 * Defines a diff hunk together with the fork-point line its old text starts at.
 */
export interface LayoutHunk extends DiffHunk {
  /**
   * The first line of the hunk's old text in the fork-point file, counted from 1.
   */
  readonly baseStart: number;
}

/**
 * Defines the two texts a layout comparison sets against each other.
 */
export interface LayoutTexts {
  readonly baseText: string;
  readonly headText: string;
}

const HunkPath = 'hunk.ts';

const LayoutEquivalence = new ScriptEquivalence({
  allow: ['comments', 'lineBreaks', 'stringChains'],
  isFragment: true,
});

/**
 * Judges whether two texts differ in layout alone, meaning they give the same tokens once comments,
 * whitespace, a comma before a closer, `string + string` chains and a parenthesized lone string are
 * set aside. A fragment the scan reads as ambiguous is not layout-only, such as one holding a `/`
 * or `/=`, a template with a substitution, or an open string or comment.
 *
 * A diff hunk can start or end mid-statement, so its text does not parse alone and the comparison
 * scans it rather than parsing it.
 */
export const isLayoutOnlyChange = ({ baseText, headText }: LayoutTexts): boolean =>
  LayoutEquivalence.differenceOf(baseText, headText, HunkPath) === null;

const linesAt = (lines: readonly string[], start: number, count: number): string =>
  lines.slice(start - 1, start - 1 + count).join('\n');

/**
 * Selects the hunks that both remove and add lines and differ in layout alone, each with the
 * fork-point line it starts at.
 *
 * @see {@link isLayoutOnlyChange} for what counts as layout alone.
 */
export const layoutOnlyHunksOf = (
  hunks: readonly DiffHunk[],
  { baseText, headText }: LayoutTexts,
): LayoutHunk[] => {
  const baseLines = baseText.split('\n');
  const headLines = headText.split('\n');
  return hunks
    .map(
      (hunk, index): LayoutHunk => ({
        ...hunk,
        baseStart:
          hunk.headStart -
          hunks
            .slice(0, index)
            .reduce((shift, prior) => shift + prior.headCount - prior.baseCount, 0),
      }),
    )
    .filter(
      hunk =>
        hunk.headCount > 0 &&
        hunk.baseCount > 0 &&
        isLayoutOnlyChange({
          baseText: linesAt(baseLines, hunk.baseStart, hunk.baseCount),
          headText: linesAt(headLines, hunk.headStart, hunk.headCount),
        }),
    );
};

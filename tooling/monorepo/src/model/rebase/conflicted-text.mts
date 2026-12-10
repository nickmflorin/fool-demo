import type { ConflictHunk, LineSpan } from './types.mts';

import { ConflictHunkContextLines } from '../../config/rebase.mts';
import { Lazy } from '../base/index.mts';

import { ConflictHunkEndPattern, ConflictHunkStartPattern } from './constants.mts';

/**
 * Reads the conflict hunks of a file git left conflicted, each with the lines of context around it.
 */
export class ConflictedText {
  readonly #lines: readonly string[];
  readonly #hunks = new Lazy(() =>
    ConflictedText.spansOf(this.#lines).map(({ first, last }) => ({
      firstLine: first + 1,
      lines: this.#lines.slice(first, last + 1),
    })),
  );

  private constructor(lines: readonly string[]) {
    this.#lines = lines;
  }

  /**
   * The file's conflict hunks in order, two whose context overlaps or touches merged into one.
   */
  public get hunks(): readonly ConflictHunk[] {
    return this.#hunks.value;
  }

  private static spansOf(lines: readonly string[]): readonly LineSpan[] {
    const spans: LineSpan[] = [];
    let start: null | number = null;
    for (const [index, line] of lines.entries()) {
      if (ConflictHunkStartPattern.test(line)) {
        start = index;
      } else if (start !== null && ConflictHunkEndPattern.test(line)) {
        const first = Math.max(0, start - ConflictHunkContextLines);
        const last = Math.min(lines.length - 1, index + ConflictHunkContextLines);
        const previous = spans.at(-1);
        if (previous !== undefined && first <= previous.last + 1) {
          spans[spans.length - 1] = { first: previous.first, last };
        } else {
          spans.push({ first, last });
        }
        start = null;
      }
    }
    return spans;
  }

  public static of(text: string): ConflictedText {
    return new ConflictedText(text.split('\n'));
  }
}

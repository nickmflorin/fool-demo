import type { BlockingLines, FileChangeData, IFileChange, LayoutRun, LineRun } from './types.mts';

import { Lazy } from '../base/index.mts';

import { DiffKind } from './types.mts';

const runKeyOf = (run: LineRun): string => `${run.headStart}:${run.headCount}`;

/**
 * Classifies each head line of one file a branch changed as touched, only re-laid out, or left as
 * the base had it.
 */
export class FileChange implements IFileChange {
  private readonly data: FileChangeData;
  readonly #blockingLines = new Lazy((): BlockingLines => {
    if (this.isNew) {
      return 'all';
    }
    const layoutOnly = new Set(this.data.layoutOnlyHunks.map(runKeyOf));
    return this.data.hunks.flatMap((hunk): (readonly [number, number])[] =>
      hunk.headCount > 0 && !layoutOnly.has(runKeyOf(hunk))
        ? [[hunk.headStart, hunk.headStart + hunk.headCount - 1]]
        : [],
    );
  });

  private constructor(data: FileChangeData) {
    this.data = data;
  }

  public get basePath(): null | string {
    return this.data.basePath;
  }

  public get blockingLines(): BlockingLines {
    return this.#blockingLines.value;
  }

  public get isNew(): boolean {
    return this.data.basePath === null;
  }

  public get path(): string {
    return this.data.path;
  }

  public static of(data: FileChangeData): FileChange {
    return new FileChange(data);
  }

  public baseLineOf(line: number | undefined): null | number {
    if (this.isNew || line === undefined) {
      return null;
    }
    if (
      this.data.hunks.some(
        hunk =>
          hunk.headCount > 0 && line >= hunk.headStart && line < hunk.headStart + hunk.headCount,
      )
    ) {
      return null;
    }
    return this.data.hunks
      .filter(hunk =>
        hunk.headCount === 0 ? hunk.headStart < line : hunk.headStart + hunk.headCount <= line,
      )
      .reduce((baseLine, hunk) => baseLine + hunk.baseCount - hunk.headCount, line);
  }

  public kindOf(line: number | undefined): DiffKind {
    if (this.isNew) {
      return DiffKind.Touched;
    }
    if (line === undefined || this.baseLineOf(line) !== null) {
      return DiffKind.Untouched;
    }
    return this.layoutRunAt(line) === null ? DiffKind.Touched : DiffKind.LayoutOnly;
  }

  public layoutRunAt(line: number | undefined): LayoutRun | null {
    if (line === undefined) {
      return null;
    }
    return (
      this.data.layoutOnlyHunks.find(
        run => line >= run.headStart && line < run.headStart + run.headCount,
      ) ?? null
    );
  }
}

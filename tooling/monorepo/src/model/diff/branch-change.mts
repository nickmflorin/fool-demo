import type {
  BlockingLines,
  ChangedLinesDocument,
  FileChangeData,
  IBranchChange,
  IFileChange,
} from './types.mts';

import { Lazy } from '../base/index.mts';

import { FileChange } from './file-change.mts';
import { DiffKind } from './types.mts';

/**
 * Classifies the lines of every file a branch changed against its base, and gathers each file's
 * lines the branch added or changed outside its layout-only hunks.
 */
export class BranchChange implements IBranchChange {
  public readonly base: string;
  public readonly files: readonly IFileChange[];
  readonly #byPath: ReadonlyMap<string, IFileChange>;
  readonly #document = new Lazy(
    (): ChangedLinesDocument => ({
      base: this.base,
      files: Object.fromEntries(
        this.files.flatMap((file): (readonly [string, BlockingLines])[] =>
          file.blockingLines === 'all' || file.blockingLines.length > 0
            ? [[file.path, file.blockingLines]]
            : [],
        ),
      ),
    }),
  );

  private constructor(base: string, files: readonly IFileChange[]) {
    this.base = base;
    this.files = files;
    this.#byPath = new Map(files.map(file => [file.path, file]));
  }

  public get document(): ChangedLinesDocument {
    return this.#document.value;
  }

  public static of(base: string, files: readonly FileChangeData[]): BranchChange {
    return new BranchChange(
      base,
      files.map(data => FileChange.of(data)),
    );
  }

  public file(path: string): IFileChange | null {
    return this.#byPath.get(path) ?? null;
  }

  public kindOf(path: string, line: number | undefined): DiffKind {
    return this.file(path)?.kindOf(line) ?? DiffKind.Untouched;
  }
}

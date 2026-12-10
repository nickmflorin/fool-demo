import type { BlockingLinesSchema, ChangedLinesDocumentSchema } from './schemas.mts';
import type { z } from 'zod';

export type BlockingLines = z.infer<typeof BlockingLinesSchema>;

export type ChangedLinesDocument = z.infer<typeof ChangedLinesDocumentSchema>;

/**
 * Defines the extent of one diff hunk in the base and head versions of a file.
 */
export interface LineRun {
  /**
   * The number of base lines the hunk replaces.
   */
  readonly baseCount: number;
  /**
   * The number of head lines the hunk puts in their place.
   */
  readonly headCount: number;
  /**
   * The first head line of the hunk, or, for a hunk with no head lines, the head line its removed
   * lines followed.
   */
  readonly headStart: number;
}

/**
 * Defines a hunk whose head lines only re-lay out lines the base held, with where those lines
 * started at the base.
 */
export interface LayoutRun extends LineRun {
  readonly baseStart: number;
}

/**
 * Defines the diff of one file a branch changed, from which a {@link FileChange} is built.
 */
export interface FileChangeData {
  /**
   * The file's path at the base, which differs from the head path where the branch moved the file,
   * or null where the file did not exist at the base.
   */
  readonly basePath: null | string;
  readonly hunks: readonly LineRun[];
  /**
   * The hunks the caller judged to change only the layout of their lines.
   */
  readonly layoutOnlyHunks: readonly LayoutRun[];
  /**
   * The file's path at the head.
   */
  readonly path: string;
}

/**
 * Defines how a branch changed one line: touched it, only re-laid it out, or left it as the base
 * had it.
 */
export const DiffKind = Object.freeze({
  LayoutOnly: 'layout-only',
  Touched: 'touched',
  Untouched: 'untouched',
} as const);

export type DiffKind = (typeof DiffKind)[keyof typeof DiffKind];

/**
 * Defines how a branch changed one file, line by line.
 */
export interface IFileChange {
  /**
   * Maps a head line to the line it held at the base, and returns null where the file is new, no
   * line is given, or the line falls in a hunk with head lines, a layout-only hunk included.
   */
  baseLineOf(line: number | undefined): null | number;
  /**
   * The file's path at the base, or null where the file is new.
   */
  readonly basePath: null | string;
  /**
   * The head lines the branch added or changed outside every layout-only hunk, as inclusive ranges,
   * or `all` where the file is new.
   */
  readonly blockingLines: BlockingLines;
  /**
   * Whether the file did not exist at the base.
   */
  readonly isNew: boolean;
  /**
   * Classifies a head line by how the branch changed it.
   *
   * Every line of a new file is touched, and in any other file, where no line is given, the result
   * is untouched.
   */
  kindOf(line: number | undefined): DiffKind;
  /**
   * Finds the layout-only hunk holding a head line, or returns null where none does.
   */
  layoutRunAt(line: number | undefined): LayoutRun | null;
  /**
   * The file's path at the head.
   */
  readonly path: string;
}

/**
 * Defines how a branch changed each of its files against a base.
 */
export interface IBranchChange {
  /**
   * The point in history the branch is compared against.
   */
  readonly base: string;
  /**
   * The blocking lines of every file that has any, keyed by the file's path.
   */
  readonly document: ChangedLinesDocument;
  /**
   * Finds the change to the file at a head path, or returns null where the branch did not change
   * it.
   */
  file(path: string): IFileChange | null;
  readonly files: readonly IFileChange[];
  /**
   * Classifies a line of a file by how the branch changed it, as untouched where the branch did not
   * change the file.
   */
  kindOf(path: string, line: number | undefined): DiffKind;
}

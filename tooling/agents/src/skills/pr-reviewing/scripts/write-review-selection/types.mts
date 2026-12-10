import type { FileError, Result } from '@tooling/lib/errors';
import type {
  ILibraryRule,
  IReviewFileClassifications,
  JsonFileModelError,
  LoadedReviewPresets,
  ReviewedPaths,
} from '@tooling/monorepo/model';

import type { ReviewSelectionFileError } from './errors.mts';

/**
 * Defines the parsed write-review-selection command line.
 */
export type WriteReviewSelectionArguments = (
  | {
      /**
       * The path of the changed-file list, or `-` for standard input.
       */
      readonly changedFiles: string;
      readonly classification?: never;
      readonly none?: never;
    }
  | { readonly changedFiles?: never; readonly classification: string; readonly none?: never }
  | {
      readonly changedFiles?: never;
      readonly classification?: never;
      /**
       * The marker of a review whose rules check is off, so the selection loads no rule.
       */
      readonly none: true;
    }
) & {
  readonly exclude: readonly string[] | undefined;
  readonly include: readonly string[] | undefined;
  readonly outputFile: string;
  readonly presets: readonly string[] | undefined;
};

/**
 * Defines the reviewed paths read from a changed-file list or a classification, or the reason no
 * rules can be selected for them.
 */
export type ReviewedPathsRead =
  | { readonly error: string; readonly paths?: never }
  | { readonly error?: never; readonly paths: ReviewedPaths };

/**
 * Defines the selection file the script writes.
 */
export interface SelectionFile {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines what the write-review-selection flow takes from its caller.
 */
export interface WriteReviewSelectionEnvironment {
  /**
   * The rule library the selection is resolved over.
   */
  readonly entries: () => readonly ILibraryRule[];
  readonly loadPresets: () => Promise<Result<LoadedReviewPresets, FileError>>;
  /**
   * The reader of the classification file `--classification` names.
   */
  readonly readClassification: (
    path: string,
  ) => Result<IReviewFileClassifications, JsonFileModelError>;
  readonly readText: (path: string) => Result<string, ReviewSelectionFileError>;
  readonly writeText: (file: SelectionFile) => Result<string, ReviewSelectionFileError>;
}

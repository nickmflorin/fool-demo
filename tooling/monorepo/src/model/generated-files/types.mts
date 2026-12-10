/**
 * Defines a file a generator writes, by its path and its content.
 */
export interface GeneratedFile {
  readonly content: string;
  /**
   * The file's path from the checkout root.
   */
  readonly path: string;
}

/**
 * Defines the result of checking committed files against the content generated for them.
 */
export interface GeneratedFilesCheckOutcome {
  /**
   * The exit status the check sets: `0` where it passes, and `1` where it fails.
   */
  readonly code: 0 | 1;
  /**
   * The report the check prints.
   */
  readonly message: string;
}

/**
 * Defines how a generated-files check compares the files, and what its report names.
 */
export interface GeneratedFilesCheckOptions {
  /**
   * Whether a difference in surrounding whitespace alone leaves a file current.
   *
   * @default false
   */
  readonly ignoresSurroundingWhitespace?: boolean;
  /**
   * The command the report on a stale file tells the reader to run.
   */
  readonly runCommand: string;
  /**
   * The source the files are generated from, named in the report on a matching file.
   */
  readonly source: string;
}

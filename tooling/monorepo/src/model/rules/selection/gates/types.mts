/**
 * Defines the file a file-writing tool is about to leave, as the gate reads it.
 */
export interface WrittenText {
  /**
   * The file as it is on disk before the write, where the write changes a file that exists.
   *
   * Where the member is absent, the whole file counts as touched and every top-level key of a
   * manifest counts as changed.
   */
  readonly before?: string;
  /**
   * The file's path relative to its checkout, which decides the file kind and whether it is a spec.
   */
  readonly repoPath: string;
  /**
   * The file as the write leaves it: a `Write` tool's content, or the file on disk with every
   * replacement of an `Edit` or a `MultiEdit` applied.
   */
  readonly text: string;
}

/**
 * Defines the text as the gates scan it.
 */
export interface ScannedText extends WrittenText {
  /**
   * The top-level keys of a `package.json` the write changes, or null where they cannot be told:
   * the file is new, either version is not an object of JSON, or the file is not a manifest.
   */
  readonly changedKeys: null | ReadonlySet<string>;
  /**
   * The code view of the text: the text itself outside a node file, and inside one the text with
   * every literal's contents blanked.
   */
  readonly code: string;
  /**
   * The code view with every comment removed, which a gate reads for a construct that English in a
   * comment spells as well.
   */
  readonly syntax: string;
}

/**
 * Defines the test that says whether a write exercises a gated rule.
 */
export type Detector = (write: ScannedText) => boolean;

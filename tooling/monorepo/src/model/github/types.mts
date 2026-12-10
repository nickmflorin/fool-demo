/**
 * Defines a GitHub repository by its owner and its name.
 */
export interface GitHubRepository {
  readonly owner: string;
  readonly repository: string;
}

/**
 * Defines one line of a diff, with its number in the revision it belongs to.
 */
export interface DiffLineText {
  readonly line: number;
  readonly text: string;
}

/**
 * Defines the lines a diff shows on one side, keyed by file path.
 */
export type DiffTexts = ReadonlyMap<string, readonly DiffLineText[]>;

/**
 * Defines the new path of each file a diff renames, keyed by its old path.
 */
export type DiffRenames = ReadonlyMap<string, string>;

/**
 * Defines one file a diff renames, by its old and its new path.
 */
export interface DiffRename {
  readonly from: string;
  readonly to: string;
}

/**
 * Describes the start line and the line count a hunk header gives for one side of a diff.
 *
 * Where the count is zero, git gives as the start the line before the change, so the first line
 * after the hunk is that start plus one.
 */
export interface DiffHunkRange {
  readonly count: number;
  readonly start: number;
}

/**
 * Defines the first line after one hunk, in the old and in the new revision of a file.
 */
export interface DiffHunkEnd {
  readonly newEnd: number;
  readonly oldEnd: number;
}

/**
 * Defines one contiguous run of removed and added lines inside a hunk.
 */
export interface DiffChangeBlock {
  readonly added: DiffLineText[];
  readonly removed: DiffLineText[];
}

/**
 * Defines what reading a unified diff gathers about one file the diff touches.
 */
export interface DiffFileSection {
  readonly added: DiffLineText[];
  readonly blocks: DiffChangeBlock[];
  fromPath: null | string;
  readonly hunkEnds: DiffHunkEnd[];
  readonly newLines: Set<number>;
  readonly oldToNew: Map<number, null | number>;
  readonly removed: DiffLineText[];
  rename: DiffRename | null;
  toPath: null | string;
}

/**
 * Defines where a diff reader stands inside a hunk, with the lines each side of the hunk has left.
 */
export interface DiffHunkCursor {
  /**
   * Whether the reader stands inside a run of removed and added lines.
   */
  inBlock: boolean;
  newLeft: number;
  newLine: number;
  oldLeft: number;
  oldLine: number;
}

/**
 * Defines the hunk position and the file section a diff reader fills as it reads one line.
 */
export interface DiffReadState {
  readonly cursor: DiffHunkCursor;
  readonly section: DiffFileSection | null;
}

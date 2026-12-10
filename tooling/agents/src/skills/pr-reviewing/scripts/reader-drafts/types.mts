/**
 * Defines the reader-drafts command's arguments as parsed.
 */
export interface ReaderDraftsArguments {
  readonly out: string;
  readonly pullRequest: number;
  readonly readers: readonly string[];
  readonly triagers: readonly string[];
}

/**
 * Defines the inputs the reader-drafts command takes from its process rather than its arguments.
 */
export interface ReaderDraftsEnvironment {
  readonly projectsDirectory: string;
  /**
   * The ids of the sessions whose transcripts are read, null where `CLAUDE_CODE_SESSION_ID` is
   * unset.
   */
  readonly sessionIds: null | readonly string[];
  /**
   * The directory the command was typed in, which a relative `--out` resolves against.
   *
   * `yarn workspace` runs the script from the workspace's own directory, so the process's working
   * directory is not where the command was typed.
   */
  readonly workingDirectory: string;
}

import type { Result } from '@tooling/lib/errors';
import type { RunCommand } from '@tooling/lib/processes';

import type { CommandError } from '../../../git/runner.mts';

/**
 * Defines the streams the tooling checks command writes its report and its errors to.
 */
export interface ToolingChecksOutput {
  readonly error: (text: string) => void;
  readonly out: (text: string) => void;
}

/**
 * Defines the command line and the process inputs the tooling checks command runs with.
 */
export interface ToolingChecksOptions {
  readonly argv: readonly string[];
  /**
   * The files changed since the given base, or `null` where the base is not in this clone.
   */
  readonly changedFiles: (base: string) => null | readonly string[];
  readonly output: ToolingChecksOutput;
  /**
   * The resolver of the changed files whose change reaches only the workspace owning them.
   */
  readonly ownerOnlyFiles: (
    base: string,
    files: readonly string[],
    print: (line: string) => void,
  ) => ReadonlySet<string>;
  readonly root: string;
  readonly run: RunCommand;
  /**
   * The files modified in the working tree and the untracked files, beside those already committed.
   */
  readonly uncommittedFiles: () => Result<string[], CommandError>;
}

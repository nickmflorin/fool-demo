import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface WorkspaceErrorConfig extends ToolingErrorConfig {
  /**
   * The workspace the error is about, as the root manifest or the caller wrote it: a name, a path
   * or a glob.
   */
  readonly reference: string;
}

/**
 * Thrown when a workspace reference, from the root manifest or a caller, does not resolve to a
 * workspace the model can use as asked.
 */
export abstract class WorkspaceError<
  C extends WorkspaceErrorConfig = WorkspaceErrorConfig,
> extends ToolingError<C> {
  public get reference(): string {
    return this.config.reference;
  }
}

/**
 * Thrown when a workspace named as a library to compile is not a library the repository compiles.
 */
export class NoCompiledLibraryError extends WorkspaceError {
  protected describe(): string {
    return `The workspace "${this.reference}" is not a compiled library.`;
  }
}

export class UnknownWorkspaceError extends WorkspaceError {
  protected describe(): string {
    return `The root manifest declares no workspace named or located at "${this.reference}".`;
  }
}

export class WorkspaceGlobError extends WorkspaceError {
  protected describe(): string {
    return (
      `The root manifest's workspaces contains a glob, "${this.reference}", and the model ` +
      'resolves literal paths only.'
    );
  }
}

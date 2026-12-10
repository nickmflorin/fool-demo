import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface ResolutionErrorConfig extends ToolingErrorConfig {
  readonly packageName: string;
}

/**
 * Thrown when a package does not resolve the way Node resolves an import from a directory.
 */
export abstract class ResolutionError<
  C extends ResolutionErrorConfig = ResolutionErrorConfig,
> extends ToolingError<C> {
  public get packageName(): string {
    return this.config.packageName;
  }
}

export interface UnresolvedModuleErrorConfig extends ResolutionErrorConfig {
  readonly directory: string;
}

export class UnresolvedModuleError extends ResolutionError<UnresolvedModuleErrorConfig> {
  public get directory(): string {
    return this.config.directory;
  }

  protected describe(): string {
    return `${this.packageName} does not resolve from ${this.directory}.`;
  }
}

export interface MissingBinaryErrorConfig extends ResolutionErrorConfig {
  /**
   * The absolute path of the package manifest that declares no such binary.
   */
  readonly manifestPath: string;
}

/**
 * Thrown when a resolved package declares no binary under its own name.
 */
export class MissingBinaryError extends ResolutionError<MissingBinaryErrorConfig> {
  public get manifestPath(): string {
    return this.config.manifestPath;
  }

  protected describe(): string {
    return `${this.manifestPath} declares no ${this.packageName} binary.`;
  }
}

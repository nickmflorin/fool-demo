import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';
import type { CommandResult } from '@tooling/lib/processes';

export interface GitErrorConfig extends ToolingErrorConfig {
  readonly result: Pick<CommandResult, 'status' | 'stderr'>;
}

/**
 * Thrown when a git command fails, naming the action it could not complete and the error it wrote.
 */
export abstract class GitError<C extends GitErrorConfig = GitErrorConfig> extends ToolingError<C> {
  public get status(): null | number {
    return this.config.result.status;
  }

  public get stderr(): string {
    return this.config.result.stderr;
  }

  protected abstract get action(): string;

  protected describe(): string {
    return `git could not ${this.action}: ${this.stderr}`;
  }
}

export interface GitChangedFilesErrorConfig extends GitErrorConfig {
  readonly since: string;
}

export class GitChangedFilesError extends GitError<GitChangedFilesErrorConfig> {
  public get since(): string {
    return this.config.since;
  }

  protected get action(): string {
    return `list the files changed since "${this.since}"`;
  }
}

/**
 * Defines what a failed `git grep` reports: the pattern it searched for and git's status.
 */
export interface GitGrepErrorConfig extends GitErrorConfig {
  readonly pattern: string;
}

/**
 * Thrown when `git grep` exits with a status other than 0 or 1.
 *
 * Git reserves status 1 for a search that matched nothing, so only another status is a failure.
 */
export class GitGrepError extends GitError<GitGrepErrorConfig> {
  public get pattern(): string {
    return this.config.pattern;
  }

  protected get action(): string {
    return `search the tracked files for "${this.pattern}"`;
  }
}

export interface GitLocalFilesErrorConfig extends GitErrorConfig {
  readonly directory: string;
}

export class GitLocalFilesError extends GitError<GitLocalFilesErrorConfig> {
  public get directory(): string {
    return this.config.directory;
  }

  protected get action(): string {
    return `list the local files under "${this.directory}"`;
  }
}

export interface GitTrackedFilesErrorConfig extends GitErrorConfig {
  readonly directory: string;
}

export class GitTrackedFilesError extends GitError<GitTrackedFilesErrorConfig> {
  public get directory(): string {
    return this.config.directory;
  }

  protected get action(): string {
    return `list the files tracked under "${this.directory}"`;
  }
}

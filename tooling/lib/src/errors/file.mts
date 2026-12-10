import type { ToolingErrorConfig } from './tooling-error.mts';

import { ToolingError } from './tooling-error.mts';

export interface FileErrorConfig extends ToolingErrorConfig {
  /**
   * The file's exact name, such as `package.json`, which the message names the file by.
   */
  readonly fileName?: string;
  /**
   * The file's format, such as `JSON`, which the message names the file by where no name is given.
   */
  readonly format?: string;
  /**
   * The file's path, or null for data read from somewhere other than a file.
   */
  readonly path: null | string;
}

/**
 * Thrown when one file cannot be read, naming the file by its name, else by its format, else as a
 * file.
 */
export abstract class FileError<
  C extends FileErrorConfig = FileErrorConfig,
> extends ToolingError<C> {
  public get fileName(): null | string {
    return this.config.fileName ?? null;
  }

  public get path(): null | string {
    return this.config.path;
  }

  protected get located(): string {
    return this.path === null
      ? `The ${this.subject} data`
      : `The ${this.subject} at "${this.path}"`;
  }

  protected get subject(): string {
    return (
      this.config.fileName ??
      (this.config.format === undefined ? 'file' : `${this.config.format} file`)
    );
  }
}

export interface FileNotFoundErrorConfig extends FileErrorConfig {
  readonly path: string;
}

export class FileNotFoundError extends FileError<FileNotFoundErrorConfig> {
  public override get path(): string {
    return this.config.path;
  }

  protected describe(): string {
    return `No ${this.subject} exists at "${this.path}".`;
  }
}

export class UnreadableFileError extends FileError {
  protected describe(): string {
    return `${this.located} could not be read or parsed.`;
  }
}

export interface InvalidFileErrorConfig extends FileErrorConfig {
  /**
   * The kind of content the file should have parsed as, such as `a manifest`, where it is known
   * beyond a schema.
   */
  readonly expected?: string;
  /**
   * The problems found in the content, one line each, where there are any to list.
   */
  readonly issues?: readonly string[];
}

export class InvalidFileError extends FileError<InvalidFileErrorConfig> {
  /**
   * The problems found in the content, one line each, or none where no list was given.
   */
  public get issues(): readonly string[] {
    return this.config.issues ?? [];
  }

  protected describe(): string {
    const failure =
      this.config.expected === undefined
        ? `${this.located} does not match its schema`
        : `${this.located} does not parse as ${this.config.expected}`;
    return this.issues.length === 0 ? `${failure}.` : `${failure}: ${this.issues.join('; ')}.`;
  }
}

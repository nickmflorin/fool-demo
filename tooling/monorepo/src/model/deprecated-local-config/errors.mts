import { messageOf } from '@larder/node-lib/errors';
import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { LocalConfigOperation } from './constants.mts';
import type { RewrittenLocalConfig } from './types.mts';

import { ConversionRefusal } from './constants.mts';

/**
 * Defines what a refused conversion reports: the file that could not be loaded and why, or the file
 * and the setting that cannot be written as a literal.
 */
export type ConversionRefusedErrorConfig = ToolingErrorConfig &
  (
    | {
        readonly code: typeof ConversionRefusal.Unloadable;
        readonly keyPath?: never;
        readonly path: string;
        readonly reason: string;
      }
    | {
        readonly code: typeof ConversionRefusal.Unprintable;
        readonly keyPath: string;
        readonly path: string;
        readonly reason?: never;
      }
  );

/**
 * An extension of {@link ToolingError} that reports why the conversion of the deprecated local
 * settings refused to run, with every file left unchanged.
 */
export class ConversionRefusedError extends ToolingError<ConversionRefusedErrorConfig> {
  public get code(): ConversionRefusal {
    return this.config.code;
  }

  public get path(): string {
    return this.config.path;
  }

  protected describe(): string {
    switch (this.config.code) {
      case ConversionRefusal.Unloadable:
        return (
          `${this.config.path} could not be loaded (${this.config.reason}), ` +
          'so nothing is converted.'
        );
      case ConversionRefusal.Unprintable:
        return (
          `The value at ${this.config.keyPath} cannot be written to ${this.config.path} as an ` +
          'object literal, so nothing is converted.'
        );
    }
  }
}

/**
 * Defines the change to a local settings file that failed, and the files the conversion had already
 * changed before it.
 */
export interface LocalConfigWriteErrorConfig extends ToolingErrorConfig {
  readonly operation: LocalConfigOperation;
  readonly path: string;
  readonly rewritten: readonly RewrittenLocalConfig[];
}

/**
 * An extension of {@link ToolingError} that reports a conversion stopped by a failed write or
 * delete, with the original text of every file it had already changed.
 */
export class LocalConfigWriteError extends ToolingError<LocalConfigWriteErrorConfig> {
  /**
   * The files the conversion changed before the failure, with the text each held before it.
   */
  public get rewritten(): readonly RewrittenLocalConfig[] {
    return this.config.rewritten;
  }

  protected describe(): string {
    return [
      `Could not ${this.config.operation} ${this.config.path} ` +
        `(${messageOf(this.config.cause)}); nothing after it was changed.`,
      ...this.config.rewritten.map(
        ({ original, path }) => `Original text of ${path}, which was already changed:\n${original}`,
      ),
    ].join('\n\n');
  }
}

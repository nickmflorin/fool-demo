import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import { BackgroundSessionCloseFailure } from './constants.mts';

/**
 * Defines the config of a {@link BackgroundSessionCloseError}.
 */
export type BackgroundSessionCloseErrorConfig = ToolingErrorConfig &
  (
    | {
        readonly failure: Exclude<
          BackgroundSessionCloseFailure,
          typeof BackgroundSessionCloseFailure.NotFound
        >;
        /**
         * The output the failed `claude` command printed.
         */
        readonly output: string;
      }
    | {
        readonly failure: typeof BackgroundSessionCloseFailure.NotFound;
        readonly output?: never;
      }
  ) & {
    readonly name: string;
  };

/**
 * Reports why a background session could not be stopped or removed, or that none carries the name.
 */
export class BackgroundSessionCloseError extends ToolingError<BackgroundSessionCloseErrorConfig> {
  protected describe(): string {
    switch (this.config.failure) {
      case BackgroundSessionCloseFailure.NotFound:
        return `claude agents lists no background session named ${this.config.name}`;
      case BackgroundSessionCloseFailure.RemoveFailed:
        return (
          `claude rm could not remove session ${this.config.name}, which is left stopped: ` +
          this.config.output
        );
      case BackgroundSessionCloseFailure.StopFailed:
        return `claude stop could not stop session ${this.config.name}: ${this.config.output}`;
      case BackgroundSessionCloseFailure.UnpushedCommits:
        return (
          `claude rm refused to remove session ${this.config.name} over its unpushed commits, ` +
          `so it is left stopped: ${this.config.output}`
        );
    }
  }
}

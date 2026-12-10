import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

/**
 * Defines the pull request whose restack could not resolve its base head.
 */
export interface RestackBaseUnresolvedErrorConfig extends ToolingErrorConfig {
  readonly pullRequest: number;
}

/**
 * Thrown when a restack request names no base head and no pull request below its own to take one
 * from.
 */
export class RestackBaseUnresolvedError extends ToolingError<RestackBaseUnresolvedErrorConfig> {
  protected describe(): string {
    return (
      `the restack of ${this.config.pullRequest} needs the pull request below it, named as ` +
      `--stack <lower>:${this.config.pullRequest}`
    );
  }
}

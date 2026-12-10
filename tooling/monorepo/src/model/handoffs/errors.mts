import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { HandoffStoreFailureReason } from './constants.mts';

/**
 * Defines the configuration of a {@link HandoffStoreError}.
 */
export interface HandoffStoreErrorConfig extends ToolingErrorConfig {
  /**
   * The directory or file the operation failed on.
   */
  readonly path: string;
  /**
   * The operation that failed.
   */
  readonly reason: HandoffStoreFailureReason;
}

/**
 * An extension of {@link ToolingError} that reports an operation of the handoff store that failed.
 */
export class HandoffStoreError extends ToolingError<HandoffStoreErrorConfig> {
  protected describe(): string {
    return `The handoff store could not ${this.config.reason} ${this.config.path}.`;
  }
}

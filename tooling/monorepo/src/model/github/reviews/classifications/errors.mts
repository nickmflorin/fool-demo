import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { ReviewCheckCell } from './types.mts';

import { checkCellLabelOf } from './review-check-cells.mts';

/**
 * Defines what an {@link UnresolvedCheckCellsError} is raised with.
 */
export interface UnresolvedCheckCellsErrorConfig extends ToolingErrorConfig {
  /**
   * The settings the config leaves to be chosen that the review did not choose.
   */
  readonly cells: readonly ReviewCheckCell[];
}

/**
 * Reports the review check settings that a config leaves to be chosen and a review did not choose.
 */
export class UnresolvedCheckCellsError extends ToolingError<UnresolvedCheckCellsErrorConfig> {
  public get cells(): readonly ReviewCheckCell[] {
    return this.config.cells;
  }

  protected describe(): string {
    return `The review config leaves these checks to be chosen: ${this.cells
      .map(checkCellLabelOf)
      .join(', ')}`;
  }
}

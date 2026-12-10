import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { RevisionRange } from '../../../rebase/types.mts';

/**
 * Defines the revision range whose diff a {@link ReAnchoringDiffError} reports unreadable.
 */
export interface ReAnchoringDiffErrorConfig extends ToolingErrorConfig {
  readonly range: RevisionRange;
}

/**
 * An extension of {@link ToolingError} that reports a diff between two revisions that could not be
 * read.
 */
export class ReAnchoringDiffError extends ToolingError<ReAnchoringDiffErrorConfig> {
  protected describe(): string {
    return `The diff from ${this.config.range.from} to ${this.config.range.to} could not be read.`;
  }
}

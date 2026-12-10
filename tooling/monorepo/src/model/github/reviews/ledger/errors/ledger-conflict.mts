import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { LedgerKey } from '../types/index.mts';

import { ledgerNameOf } from '../key.mts';

/**
 * Defines what a {@link LedgerConflict} reports about the revisions it compared.
 */
export interface LedgerConflictConfig extends ToolingErrorConfig {
  readonly expectedRevision: null | number;
  readonly key: LedgerKey;
  readonly storedRevision: null | number;
}

/**
 * An extension of {@link ToolingError} that reports a save or a prune whose expected revision is
 * not the stored one.
 */
export class LedgerConflict extends ToolingError<LedgerConflictConfig> {
  public get storedRevision(): null | number {
    return this.config.storedRevision;
  }

  protected describe(): string {
    return (
      `The review ledger for ${ledgerNameOf(this.config.key)} is at revision ` +
      `${this.config.storedRevision ?? 'none'}, ` +
      `not the expected ${this.config.expectedRevision ?? 'none'}.`
    );
  }
}

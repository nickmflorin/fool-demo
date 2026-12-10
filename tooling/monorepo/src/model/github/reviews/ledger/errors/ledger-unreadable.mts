import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { LedgerKey } from '../types/index.mts';

import { ledgerNameOf } from '../key.mts';

/**
 * Defines what a {@link LedgerUnreadable} reports about the ledger it could not read.
 */
export interface LedgerUnreadableConfig extends ToolingErrorConfig {
  readonly key: LedgerKey;
  readonly reason: string;
}

/**
 * An extension of {@link ToolingError} that reports a stored ledger that cannot be parsed.
 */
export class LedgerUnreadable extends ToolingError<LedgerUnreadableConfig> {
  protected describe(): string {
    return (
      `The review ledger for ${ledgerNameOf(this.config.key)} cannot be read: ` +
      `${this.config.reason}`
    );
  }
}

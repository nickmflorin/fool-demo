import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { LedgerKey } from '../types/index.mts';

import { ledgerNameOf } from '../key.mts';

/**
 * Defines what a {@link LedgerQuarantinedNow} reports about the ledger it moved aside.
 */
export interface LedgerQuarantinedNowConfig extends ToolingErrorConfig {
  readonly key: LedgerKey;
  readonly quarantinedPath: string;
}

/**
 * An extension of {@link ToolingError} that reports a ledger found corrupt and quarantined by the
 * same call that was asked to clear its quarantine marker.
 */
export class LedgerQuarantinedNow extends ToolingError<LedgerQuarantinedNowConfig> {
  protected describe(): string {
    const ledger = ledgerNameOf(this.config.key);
    return (
      `The review ledger for ${ledger} was found corrupt just now and moved aside to ` +
      `${this.config.quarantinedPath}, so its quarantine marker is kept. Check the pull request ` +
      'for what is already posted, then run the command again.'
    );
  }
}

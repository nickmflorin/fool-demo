import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { LedgerKey, LedgerLock } from '../types/index.mts';

import { ledgerNameOf } from '../key.mts';

/**
 * Defines what a {@link LedgerBusy} reports about the lock it met.
 */
export interface LedgerBusyConfig extends ToolingErrorConfig {
  readonly holder: LedgerLock | null;
  readonly key: LedgerKey;
}

/**
 * An extension of {@link ToolingError} that reports a ledger whose lock another writer holds.
 */
export class LedgerBusy extends ToolingError<LedgerBusyConfig> {
  public get holder(): LedgerLock | null {
    return this.config.holder;
  }

  protected describe(): string {
    const { holder, key } = this.config;
    return holder === null
      ? `The review ledger for ${ledgerNameOf(key)} is held by another writer.`
      : `The review ledger for ${ledgerNameOf(key)} is held by session ${holder.sessionId} ` +
          `(process ${holder.processId}) since ${holder.acquiredAt}.`;
  }
}

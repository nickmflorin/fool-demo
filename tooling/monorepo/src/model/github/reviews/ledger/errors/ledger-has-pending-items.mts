import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { ItemKey, LedgerKey } from '../types/index.mts';

import { ledgerNameOf } from '../key.mts';

/**
 * Defines what a {@link LedgerHasPendingItems} reports about the ledger it kept.
 */
export interface LedgerHasPendingItemsConfig extends ToolingErrorConfig {
  readonly items: readonly ItemKey[];
  readonly key: LedgerKey;
}

/**
 * An extension of {@link ToolingError} that reports a ledger kept from pruning because it still
 * holds pending items.
 */
export class LedgerHasPendingItems extends ToolingError<LedgerHasPendingItemsConfig> {
  public get items(): readonly ItemKey[] {
    return this.config.items;
  }

  protected describe(): string {
    const ledger = ledgerNameOf(this.config.key);
    const count = this.config.items.length;
    return `The review ledger for ${ledger} holds ${count} pending item(s), so it is kept.`;
  }
}

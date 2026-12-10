import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { LedgerKey, LedgerLock } from '../types/index.mts';

import { ledgerNameOf } from '../key.mts';

/**
 * Defines what a {@link LedgerLockNotHeld} reports about the refused save.
 */
export interface LedgerLockNotHeldConfig extends ToolingErrorConfig {
  /**
   * The lock another session holds, or `null` where no session holds one.
   */
  readonly holder: LedgerLock | null;
  readonly key: LedgerKey;
  /**
   * The session whose save was refused.
   */
  readonly sessionId: string;
}

/**
 * An extension of {@link ToolingError} that reports a save by a session that does not hold the
 * ledger's lock.
 */
export class LedgerLockNotHeld extends ToolingError<LedgerLockNotHeldConfig> {
  public get holder(): LedgerLock | null {
    return this.config.holder;
  }

  protected describe(): string {
    const refusal =
      `Session ${this.config.sessionId} cannot save the review ledger for ` +
      `${ledgerNameOf(this.config.key)}`;
    return this.config.holder === null
      ? `${refusal}: no session holds its lock.`
      : `${refusal}: session ${this.config.holder.sessionId} ` +
          `(process ${this.config.holder.processId}) holds its lock.`;
  }
}

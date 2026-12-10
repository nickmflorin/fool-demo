import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { ReadOnlyLedgerAvailability } from '../enums.mts';
import type { LedgerKey } from '../types/index.mts';

import { LedgerAvailability } from '../enums.mts';
import { ledgerNameOf } from '../key.mts';

/**
 * Defines the ledger a {@link LedgerReadOnly} refuses to write, and the state it was found in.
 */
export interface LedgerReadOnlyConfig extends ToolingErrorConfig {
  readonly availability: ReadOnlyLedgerAvailability;
  readonly key: LedgerKey;
}

const ReadOnlyCauses = {
  [LedgerAvailability.Newer]: 'is from a newer schema version',
  [LedgerAvailability.Unreadable]: 'could not be read',
} as const satisfies Record<ReadOnlyLedgerAvailability, string>;

/**
 * An extension of {@link ToolingError} that reports a ledger write refused, because the ledger was
 * written by a newer schema version or could not be read.
 *
 * Tooling of an older version drops the keys it does not know when it saves the file back, so it
 * leaves a ledger of a newer version as it is.
 */
export class LedgerReadOnly extends ToolingError<LedgerReadOnlyConfig> {
  protected describe(): string {
    const name = ledgerNameOf(this.config.key);
    const cause = ReadOnlyCauses[this.config.availability];
    return `The review ledger for ${name} ${cause} and is read-only here.`;
  }
}

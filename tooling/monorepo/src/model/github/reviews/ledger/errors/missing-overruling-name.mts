import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { ItemKey } from '../types/index.mts';

export interface MissingOverrulingNameConfig extends ToolingErrorConfig {
  readonly item: ItemKey;
}

export class MissingOverrulingName extends ToolingError<MissingOverrulingNameConfig> {
  public get item(): ItemKey {
    return this.config.item;
  }

  protected describe(): string {
    return (
      `The review ledger cannot drop item ${this.config.item} as overruled ` +
      'without naming what overruled it.'
    );
  }
}

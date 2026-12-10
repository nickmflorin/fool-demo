import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { ClosedState, PendingState, RoundState } from '../enums.mts';
import type { ItemMove, RoundMove } from '../transitions.mts';
import type { ItemKey, RoundId } from '../types/index.mts';

/**
 * Defines what an {@link IllegalTransition} reports about the refused move.
 */
export type IllegalTransitionConfig = ToolingErrorConfig &
  (
    | {
        readonly from: ClosedState | null | PendingState;
        readonly item: ItemKey;
        readonly move: ItemMove;
        readonly round?: never;
      }
    | {
        readonly from: null | RoundState;
        readonly item?: never;
        readonly move: RoundMove;
        readonly round: RoundId;
      }
  );

/**
 * An extension of {@link ToolingError} that reports an item or a round move its state does not
 * allow.
 */
export class IllegalTransition extends ToolingError<IllegalTransitionConfig> {
  public get from(): ClosedState | null | PendingState | RoundState {
    return this.config.from;
  }

  public get move(): ItemMove | RoundMove {
    return this.config.move;
  }

  protected describe(): string {
    const subject =
      this.config.item === undefined ? `round ${this.config.round}` : `item ${this.config.item}`;
    const from = this.config.from ?? 'an absent state';
    return `The review ledger cannot ${this.config.move} ${subject} from ${from}.`;
  }
}

import type {
  BranchCoordinationEventFieldsSchema,
  BranchCoordinationEventSchema,
} from './schemas.mts';
import type { DateTime } from 'luxon';
import type { z } from 'zod';

/**
 * Defines one branch coordination event as the events file stores it.
 */
export type BranchCoordinationEvent = z.infer<typeof BranchCoordinationEventSchema>;

/**
 * Defines a branch coordination event as a session supplies it, before the time is stamped.
 */
export type BranchCoordinationEventInput = z.infer<typeof BranchCoordinationEventFieldsSchema>;

/**
 * Defines the branch, the clock and the primary checkout's root a {@link BranchCoordination} is
 * built over.
 */
export interface BranchCoordinationAtOptions {
  readonly branch: string;
  readonly now: () => DateTime<true>;
  readonly primaryCheckoutRoot: string;
}

/**
 * Defines the events a session has not read and the position that marks them read.
 */
export interface UnreadBranchCoordinationEvents {
  readonly events: readonly BranchCoordinationEvent[];
  readonly position: number;
}

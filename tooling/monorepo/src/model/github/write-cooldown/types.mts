import type { StoredWriteCooldownSchema } from './schemas.mts';
import type { Timestamp } from '../reviews/ledger/index.mts';
import type { DateTime } from 'luxon';
import type { z } from 'zod';

export type StoredWriteCooldown = z.infer<typeof StoredWriteCooldownSchema>;

/**
 * Defines the state of GitHub's secondary rate limit, as a {@link GitHubWriteCooldown} reports it.
 */
export interface WriteCooldownState {
  /**
   * The time the block lifts, as an ISO 8601 UTC time, or null where no block is in effect.
   */
  readonly blockedUntil: null | Timestamp;
  /**
   * The factor a paced review's wait between threads is multiplied by, which is 1 where no refusal
   * still counts toward it. A refusal stops counting once {@link RateLimitRefusalMemoryMs} has
   * passed since the block lifted.
   */
  readonly paceMultiplier: number;
}

/**
 * Defines the waits GitHub stated with a write it refused under a rate limit.
 */
export interface WriteCooldownRefusal {
  /**
   * The UTC epoch second at which GitHub's `x-ratelimit-reset` header said the exhausted rate limit
   * resets, or null where the refusal stated no exhausted rate limit.
   *
   * GitHub asks for a wait until the reset only where the remaining count it states is 0.
   */
  readonly resetsAtEpochSeconds: null | number;
  /**
   * The seconds GitHub's `retry-after` header asked for before the next write, or null where the
   * refusal stated none.
   */
  readonly retryAfterSeconds: null | number;
}

/**
 * Defines what a {@link GitHubWriteCooldown} is built over.
 */
export interface WriteCooldownDependencies {
  /**
   * The clock the cooldown reads the current time from.
   */
  readonly now: () => DateTime;
  /**
   * The path of the file that stores the cooldown.
   */
  readonly path: string;
}

/**
 * Defines what {@link GitHubWriteCooldown.at} builds a cooldown over.
 */
export interface WriteCooldownLocation {
  /**
   * The root of the checkout whose machine-local data store holds the cooldown's file.
   */
  readonly checkoutRoot: string;
  /**
   * The clock the cooldown reads the current time from.
   */
  readonly now: () => DateTime;
}

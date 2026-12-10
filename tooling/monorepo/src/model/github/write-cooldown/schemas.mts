import { DateTime } from 'luxon';
import { z } from 'zod';

import { TimestampSchema } from '../reviews/ledger/index.mts';

/**
 * Defines the write cooldown as its file stores it.
 *
 * Zod's `datetime()` accepts some times that Luxon reads as invalid, or whose year no longer fits
 * in four digits once converted to UTC, so a stored block time is also held to what Luxon reads
 * back, and a file holding such a time reads as a cooldown that cannot be read.
 */
export const StoredWriteCooldownSchema = z.object({
  blockedUntil: TimestampSchema.refine(time => {
    const parsed = DateTime.fromISO(time, { zone: 'utc' });
    return parsed.isValid && TimestampSchema.safeParse(parsed.toISO()).success;
  }).nullable(),
  refusals: z.number().int().nonnegative(),
});

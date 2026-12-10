import { z } from 'zod';

/**
 * Defines a background worker's list of the keys it has yet to settle, as its `.queued` file
 * stores it.
 */
export const QueueSchema = z.object({
  keys: z.array(z.string()),
  startedAt: z.string().datetime({ offset: true }),
});

import { z } from 'zod';

/**
 * Defines the source stamp as its file in a library's `dist` stores it.
 */
export const SourceStampSchema = z.object({
  buildInfos: z.record(z.string(), z.string()),
  emittedAt: z.number().optional(),
  sources: z.record(z.string(), z.string()),
  stampedAt: z.number(),
});

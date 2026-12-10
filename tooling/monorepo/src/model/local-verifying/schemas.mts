import { z } from 'zod';

/**
 * Defines a check's waiver as the waiver file stores it.
 */
export const CheckWaiverSchema = z.object({
  at: z.string().datetime(),
  base: z.string(),
  fingerprint: z.string(),
  id: z.string(),
  reason: z.string().trim().min(1),
});

/**
 * Defines a spec's recorded pass as its pass record file stores it.
 */
export const SpecPassSchema = z
  .object({
    at: z.string(),
    fingerprint: z.string(),
    path: z.string(),
  })
  .strict();

/**
 * Defines a spec that runs a source, with the fingerprint the spec had, as a source's coverage
 * record stores it.
 */
export const SpecImporterSchema = z.object({
  fingerprint: z.string(),
  path: z.string(),
});

/**
 * Defines a source's carried coverage as its coverage record file stores it.
 */
export const SourceCoverageSchema = z.object({
  hash: z.string(),
  importers: z.array(SpecImporterSchema),
  path: z.string(),
});

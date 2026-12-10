import { z } from 'zod';

const DependencyMapSchema = z.record(z.string(), z.string().optional());

/**
 * Defines the Yarn catalogs as the catalog file stores them: the default one and the named ones.
 */
export const CatalogSchema = z.object({
  catalog: DependencyMapSchema,
  catalogs: z.record(z.string(), DependencyMapSchema.optional()).optional(),
});

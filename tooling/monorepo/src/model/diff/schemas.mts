import { z } from 'zod';

const LineNumberSchema = z.number().int().positive();

/**
 * Defines the head lines a branch added or changed in a file outside its layout-only hunks, as
 * inclusive ranges, or `all` for a new file.
 */
export const BlockingLinesSchema = z.union([
  z.literal('all'),
  z.array(z.tuple([LineNumberSchema, LineNumberSchema]).readonly()).readonly(),
]);

/**
 * Defines a branch's blocking lines, keyed by repository-relative file path, with the base they
 * were measured against.
 */
export const ChangedLinesDocumentSchema = z
  .object({
    base: z.string(),
    files: z.record(z.string(), BlockingLinesSchema).readonly(),
  })
  .readonly();

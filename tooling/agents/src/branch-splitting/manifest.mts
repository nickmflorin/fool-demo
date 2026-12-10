import { z } from 'zod';

/**
 * Defines the shape of a split manifest: the ref the work is split from, and the branches cut from
 * it in the order they stack.
 */
export const SplitManifestSchema = z.object({
  branches: z
    .array(
      z.object({
        allowDangling: z.array(z.string()).optional(),
        message: z.string().min(1),
        name: z.string().min(1),
        parent: z.string().min(1),
        partials: z
          .array(z.object({ hunks: z.array(z.number().int().min(0)), path: z.string().min(1) }))
          .optional(),
        paths: z.array(z.string().min(1)),
        rewrites: z
          .array(z.object({ from: z.string(), path: z.string(), to: z.string() }))
          .optional(),
      }),
    )
    .min(1),
  source: z.string().min(1),
});

export type SplitManifest = z.infer<typeof SplitManifestSchema>;

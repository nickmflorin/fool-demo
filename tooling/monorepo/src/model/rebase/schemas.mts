import { posix, win32 } from 'node:path';

import { z } from 'zod';

import { DotSegments, DriveLetter, SegmentSeparator } from './constants.mts';

const isCheckoutRelative = (path: string): boolean =>
  !path.split(SegmentSeparator).some(segment => DotSegments.includes(segment)) &&
  !posix.isAbsolute(path) &&
  !win32.isAbsolute(path) &&
  !DriveLetter.test(path);

/**
 * Defines the conflict-resolver manifest as the file stores it: a list of paths relative to the
 * checkout root.
 */
export const ConflictResolverManifestSchema = z.object({
  paths: z
    .array(
      z
        .string()
        .min(1)
        .refine(isCheckoutRelative, 'a path is relative to the checkout root, with no . or ..'),
    )
    .readonly(),
});

export type ConflictResolverManifestData = z.infer<typeof ConflictResolverManifestSchema>;

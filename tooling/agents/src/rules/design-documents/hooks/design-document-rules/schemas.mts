import { isAbsolute } from 'node:path';

import { z } from 'zod';

/**
 * Defines the per-machine design-document setting as its JSON file holds it.
 *
 * A relative directory is refused rather than resolved, because the file sits in the main checkout
 * while a session may run in any worktree of it, and no one base would read it the same way in
 * each.
 */
export const LocalSettingsSchema = z.object({
  directories: z.array(
    z.string().refine(directory => isAbsolute(directory), 'must be an absolute path'),
  ),
});

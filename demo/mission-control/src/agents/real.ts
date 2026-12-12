import type { RunProfile } from '../profiles.ts';
import type { LiveSource } from './live.ts';

import { repositoryOf } from '../control/real.ts';

/**
 * Builds the source of real agents, which work on the repository the active profile names.
 */
export const createRealSource = (repoRoot: string, profile: () => RunProfile): LiveSource => ({
  openWorld: () => Promise.reject(new Error('This checkout has no live agents yet.')),
  prepareBoard: null,
  repository: () => repositoryOf(repoRoot, profile()),
});

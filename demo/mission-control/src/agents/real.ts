import type { RunProfile } from '../profiles.ts';
import type { LiveSource } from './live.ts';

import { openLiveWorld } from '../../../live/open.mts';
import { repositoryOf } from '../control/real.ts';

export interface RealSourceOptions {
  /**
   * The environment of this process, which `gh` and the sessions' programs are found through.
   */
  environment: Readonly<Record<string, string | undefined>>;
  profile: () => RunProfile;
  repoRoot: string;
}

/**
 * Builds the source of real agents, which work on the repository the active profile names. They
 * open on the board as it stands.
 */
export const createRealSource = ({
  environment,
  profile,
  repoRoot,
}: RealSourceOptions): LiveSource => ({
  isRehearsal: false,
  openWorld: () => openLiveWorld({ environment, profile: profile().name }),
  prepareBoard: null,
  repository: () => repositoryOf(repoRoot, profile()),
});

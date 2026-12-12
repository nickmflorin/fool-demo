import { GitClient } from '@tooling/github/client';

import type { PauseTrigger } from './types.mts';

import { RunProfiles } from '../profiles/profile.mts';

/**
 * Describes where a run's GitHub actions land and where it pauses, as its profile sets them.
 */
export interface RunTarget {
  pausePoints: readonly PauseTrigger[];
  /**
   * The repository as owner/name, where the profile's GitHub is real; null where it is simulated.
   */
  repo: null | string;
}

/**
 * Resolves a run's target from the profile it names, reading the repository from the origin of
 * the checkout at `checkoutRoot`. With no profile, the run pauses where `pausePoints` says and
 * names no repository.
 */
export const targetOf = (
  profile: string | undefined,
  pausePoints: readonly PauseTrigger[],
  checkoutRoot: string,
): RunTarget => {
  if (profile === undefined) {
    return { pausePoints, repo: null };
  }
  const read = RunProfiles.at().read(profile);
  const origin = (() => {
    switch (read.github) {
      case 'real':
        return GitClient.at({ cwd: checkoutRoot }).getOriginGitHubRepository();
      case 'simulated':
        return null;
    }
  })();
  return {
    pausePoints: read.engine?.pausePoints ?? pausePoints,
    repo: origin === null ? null : `${origin.owner}/${origin.repository}`,
  };
};

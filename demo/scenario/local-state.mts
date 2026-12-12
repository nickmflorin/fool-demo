import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { CiStateFile, ciStatePathOf } from '../ci/state.mts';

/**
 * Defines the folders under the main checkout's local store that hold the state of one demo run.
 *
 * Mission Control's recorded runs sit beside them and are no run's state: a take outlives a reset.
 */
export const RunStateFolders: readonly string[] = [
  'branch-coordination',
  'statusline/pull-requests',
  'pr-ledgers',
  'attention-obligations',
  'claim-releases',
];

export const LocalStorePath = '.store/.data.local';

/**
 * Removes the folders that hold the state of one demo run from the main checkout's local store, and
 * the simulated CI's overrides and runs, keeping its pace.
 */
export const clearRunState = (mainCheckoutRoot: string): void => {
  for (const folder of RunStateFolders) {
    rmSync(join(mainCheckoutRoot, LocalStorePath, folder), { force: true, recursive: true });
  }
  CiStateFile.at(ciStatePathOf(mainCheckoutRoot)).clearRuns();
};

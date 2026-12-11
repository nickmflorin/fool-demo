import { rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Defines the folders under the main checkout's local store that hold the state of one demo run.
 */
export const RunStateFolders: readonly string[] = [
  'branch-coordination',
  'statusline/pull-requests',
  'pr-ledgers',
  'attention-obligations',
  'claim-releases',
  'mission-control',
];

export const LocalStorePath = '.store/.data.local';

/**
 * Removes the folders that hold the state of one demo run from the main checkout's local store.
 */
export const clearRunState = (mainCheckoutRoot: string): void => {
  for (const folder of RunStateFolders) {
    rmSync(join(mainCheckoutRoot, LocalStorePath, folder), { force: true, recursive: true });
  }
};

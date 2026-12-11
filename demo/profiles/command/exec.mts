/**
 * Lists, shows and switches the demo's run profiles.
 *
 * @example
 *   yarn workspace @larder/demo profile list [--json]
 *   yarn workspace @larder/demo profile show offline [--json]
 *   yarn workspace @larder/demo profile use offline
 */
import { join } from 'node:path';

import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';

import { RunProfiles } from '../profile.mts';

import { main } from './main.mts';

const checkoutRoot = workTreeRootOf(process.cwd());

const mainCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;

process.exitCode = main(process.argv.slice(2), {
  profiles: RunProfiles.at(undefined, join(mainCheckoutRoot, 'demo', 'profiles')),
  writeError: text => process.stderr.write(`${text}\n`),
  writeOutput: text => process.stdout.write(`${text}\n`),
});

/**
 * Manages the local fake GitHub: `up` creates the bare remote, the sandbox clone and the store,
 * `reset` returns the store and the remote to the seed base, `down` removes them, and `state`
 * prints the store for Mission Control.
 *
 * @example
 *   yarn workspace @larder/demo github fake up [--no-install] [--source origin/main]
 *   yarn workspace @larder/demo github fake reset
 *   yarn workspace @larder/demo github fake state --json
 *   yarn workspace @larder/demo github fake down
 */
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';

import { FakeEnvironment } from '../environment.mts';
import { fakePathsOf } from '../paths.mts';

import { main } from './main.mts';

const checkoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  checkoutRoot: mainCheckoutOf(checkoutRoot) ?? checkoutRoot,
  environment: FakeEnvironment.at(fakePathsOf()),
  writeError: text => process.stderr.write(`${text}\n`),
  writeOutput: text => process.stdout.write(`${text}\n`),
});

/**
 * Runs the `trouble` command.
 *
 * @example
 *   yarn workspace @larder/demo trouble status --json
 */
import { rmSync } from 'node:fs';

import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';

import { plant } from '../plant.mts';

import { main } from './main.mts';

const cwd = process.env.INIT_CWD ?? process.cwd();
const checkoutRoot = workTreeRootOf(process.cwd());
const mainCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;

process.exitCode = main(process.argv.slice(2), {
  checkoutRoot,
  cwd,
  mainCheckoutRoot,
  plant,
  removeDirectory: path => {
    rmSync(path, { force: true, recursive: true });
  },
  writeError: text => {
    process.stderr.write(text);
  },
  writeOutput: text => {
    process.stdout.write(text);
  },
});

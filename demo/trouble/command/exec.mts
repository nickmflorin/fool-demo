/**
 * Runs the `trouble` command.
 *
 * @example
 *   yarn workspace @larder/demo trouble status --json
 */
import { rmSync } from 'node:fs';

import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';

import { plantWith } from '../plant.mts';

import { main } from './main.mts';

/* eslint-disable-next-line larder/no-process-env -- the one read of the process environment, which
   this entry point hands to every process it starts. */
const environment = process.env;

const cwd = environment.INIT_CWD ?? process.cwd();
const checkoutRoot = workTreeRootOf(process.cwd());
const mainCheckoutRoot = mainCheckoutOf(checkoutRoot) ?? checkoutRoot;

process.exitCode = main(process.argv.slice(2), {
  checkoutRoot,
  cwd,
  mainCheckoutRoot,
  plant: plantWith(environment),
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

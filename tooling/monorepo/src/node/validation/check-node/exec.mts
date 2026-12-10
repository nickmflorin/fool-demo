/**
 * Checks that the running Node clears the floor the root manifest declares as `engines.node`, and
 * fails with the command that fixes it where it does not. The root `postinstall` runs it, so an
 * install on a Node below the floor fails rather than leaving commands that load and run nothing.
 *
 * @example
 * yarn install
 *
 * @example
 * yarn workspace @tooling/monorepo node:check
 */
import { main } from './main.mts';

process.exitCode = main();

/**
 * Checks that the sub-type comparison table in the taxonomy rule and its wiki page matches what
 * `tooling/monorepo/src/config/monorepo.mts` declares, and on a mismatch prints the table the
 * declaration produces, so fixing a page is a paste.
 *
 * @example
 * yarn workspaces:table
 *
 * @example
 * yarn workspace @tooling/docs workspaces:table
 */
import { main } from './main.mts';

main();

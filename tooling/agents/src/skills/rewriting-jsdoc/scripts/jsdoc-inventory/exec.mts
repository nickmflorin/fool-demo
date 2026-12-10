/**
 * Lists every JSDoc block in a set of files with the declaration kind beneath it, what the shape
 * check would report and the backticked names the block could link, so a sweep can be planned from
 * one listing rather than from opening each file.
 *
 * Arguments:
 * - `<file>...`: lists every block in the named files, resolved against the directory the command
 *   was typed in.
 * - `--base <ref>`: lists instead only the blocks with a line changed since that ref, in the
 *   TypeScript sources outside the suites that the commits since it and the working tree changed.
 *
 * @example
 * yarn workspace @tooling/agents jsdoc:inventory tooling/agents/src/settings/overrides.mts
 *
 * @example
 * yarn workspace @tooling/agents jsdoc:inventory --base origin/main
 */
import { resolve } from 'node:path';

import { invocationDir } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { inventoryArgumentsOf, inventoryListingFor } from './inventory.mts';

/* A named file is resolved against the directory yarn was invoked from, since a workspace script
   runs inside the workspace. */
const { base, named } = inventoryArgumentsOf(process.argv.slice(2));
const invokedFrom = invocationDir(process.env, process.cwd());
const files = named.map(file => resolve(invokedFrom, file));
for (const line of inventoryListingFor({ base, named: files, root: Repository.current().root })) {
  stdout.write(line);
}

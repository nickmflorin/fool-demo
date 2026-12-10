/**
 * Generates the script tables of the monorepo reference pages from the code that declares them, and
 * checks that the git hook table names every hook file.
 *
 * Arguments:
 * - `--check`: fails naming each missing and each extra row when a committed region differs from
 *   what the code generates, or when the hook table disagrees with `.husky/`, and writes nothing.
 *
 * @example
 * yarn docs:inventories
 *
 * @example
 * yarn docs:inventories:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { runValidator } from '@tooling/lib/validator';
import { Repository } from '@tooling/monorepo/model';

import { syncRegion } from '../../../regions/index.mts';

import { readInventories } from './pages.mts';

const repository = Repository.current();
const { defects, regions } = readInventories({ repository });
const defectCode = runValidator({
  errors: defects,
  summary: () =>
    'Fix each disagreement named above and re-run: a script needs an entry in ' +
    'tooling/monorepo/src/config/workspaces.mts, and a hook file needs a row in the table.',
});
process.exitCode = defectCode;
if (defectCode === 0) {
  for (const { page, region, ...rendering } of regions) {
    const outcome = await syncRegion({
      check: process.argv.includes('--check'),
      page,
      region,
      render: () => rendering,
      repository,
    });
    for (const message of outcome.messages) {
      stdout.log(message);
    }
    process.exitCode = Math.max(process.exitCode, outcome.code);
  }
}

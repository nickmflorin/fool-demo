/**
 * Splits the JSDoc blocks of the files in scope into shards for the rewriter agents, and prints a
 * summary of what it wrote.
 *
 * Arguments:
 * - `--fix <names>`: required, a comma-separated list of the rewrites the shards ask for.
 * - `--out <dir>`: required, the directory the shards, the briefs and the ledger go in.
 * - `--scope <paths…>`: limits the sweep to these paths.
 * - `--branch <base>`: limits the sweep to the files the branch changed against this base.
 * - `--all`: sweeps every file rather than a scope.
 * - `--split <n>`: divides the scope into this many areas, 1 by default.
 * - `--shard-size <n>`: sets the number of blocks in a shard, 230 by default.
 * - `--exclude <paths…>`: leaves these paths out of the sweep.
 *
 * @example
 * yarn workspace @tooling/agents jsdoc:sweep --fix existence,vantage --out /tmp/sweep --branch main
 *
 * @example
 * yarn workspace @tooling/agents jsdoc:sweep --fix shape --out /tmp/sweep \
 *   --scope services/api/src --exclude services/api/src/migrations --split 2 --shard-size 150
 *
 * @example
 * yarn workspace @tooling/agents jsdoc:sweep --fix how --out /tmp/sweep --all
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { scopeSourceAt } from '../../../../sweeps/index.mts';

import { jsdocSweepArgumentsOf, jsdocSweepSummaryOf, prepareJsdocSweep } from './sweep.mts';

const { root } = Repository.current();
const args = jsdocSweepArgumentsOf(process.argv.slice(2));
const areas = prepareJsdocSweep({ args, root, source: scopeSourceAt(root) });
for (const line of jsdocSweepSummaryOf(areas, args.items)) {
  stdout.write(line);
}

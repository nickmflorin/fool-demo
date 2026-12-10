/**
 * Prepares a prose sweep: writes the shards and the brief of each area the scope resolves to, for
 * the prose-rewriter agents to take.
 *
 * Arguments:
 * - `--fix <names>`: the comma-separated rewrites the shards apply.
 * - `--out <dir>`: the directory the shards, the briefs and the ledger are written to.
 * - `--scope <paths…>`: limits the sweep to the named pages and directories.
 * - `--branch <base>`: limits the sweep to the pages the branch changed against that base.
 * - `--all`: sweeps every page in scope of the prose rules.
 * - `--split <n>`: divides the pages into that many areas, 1 by default.
 * - `--shard-size <n>`: the number of lines a shard holds before the next begins, 1500 by default.
 * - `--exclude <paths…>`: leaves the named pages and directories out.
 *
 * @example
 * yarn workspace @tooling/agents prose:sweep --fix lists --out out --scope docs --shard-size 800
 *
 * @example
 * yarn workspace @tooling/agents prose:sweep --fix terms --out out --branch main --exclude docs
 *
 * @example
 * yarn workspace @tooling/agents prose:sweep --fix sentences,lists --out out --all --split 4
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { scopeSourceAt } from '../../../../sweeps/index.mts';

import { prepareProseSweep, proseSweepArgumentsOf, proseSweepSummaryOf } from './sweep.mts';

const { root } = Repository.current();
const areas = prepareProseSweep({
  args: proseSweepArgumentsOf(process.argv.slice(2)),
  root,
  source: scopeSourceAt(root),
});
for (const line of proseSweepSummaryOf(areas)) {
  stdout.write(line);
}

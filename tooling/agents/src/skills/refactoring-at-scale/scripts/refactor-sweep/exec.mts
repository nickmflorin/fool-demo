/**
 * Prepares a refactor sweep: records the base commit, runs the codemod where one is given, and
 * writes the shards and the brief of each area the scope resolves to.
 *
 * Arguments:
 * - `--out <dir>`: the directory the run record, the shards and the briefs are written to.
 * - `--codemod <path>`: a codemod run over the checkout before the shards are cut.
 * - `--scope <paths…>`: limits the sweep to the named files and directories.
 * - `--branch <base>`: limits the sweep to the files the branch changed against that base.
 * - `--all`: sweeps every tracked file.
 * - `--split <n>`: divides the files into that many areas, 1 by default.
 * - `--files-per-shard <n>`: the number of files one area agent takes, 8 by default.
 * - `--exclude <paths…>`: leaves the named files and directories out.
 *
 * @example
 * yarn workspace @tooling/agents refactor:sweep --out out --scope tooling --files-per-shard 6
 *
 * @example
 * yarn workspace @tooling/agents refactor:sweep --out out --codemod rename.mts --branch main
 *
 * @example
 * yarn workspace @tooling/agents refactor:sweep --out out --all --split 4 --exclude docs
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { scopeSourceAt } from '../../../../sweeps/index.mts';

import {
  prepareRefactorSweep,
  refactorSweepArgumentsOf,
  refactorSweepSummaryOf,
} from './sweep.mts';

const { root } = Repository.current();
const result = prepareRefactorSweep({
  args: refactorSweepArgumentsOf(process.argv.slice(2)),
  root,
  source: scopeSourceAt(root),
});
for (const line of refactorSweepSummaryOf(result)) {
  stdout.write(line);
}

/**
 * Runs the lint, tests and typecheck that CI's tooling jobs run, for the tooling workspaces the
 * change reaches.
 *
 * Arguments:
 * - `--base <ref>`: measures the change from that ref rather than `origin/main`.
 * - `--all`: runs every tooling workspace, whatever changed.
 * - `--only <kinds>`: runs only the comma list of `lint`, `tests` and `typecheck` given.
 *
 * @example
 * yarn ci:tooling
 *
 * @example
 * yarn ci:tooling --base origin/main --only lint,tests
 *
 * @example
 * yarn ci:tooling --all
 *
 * @example
 * yarn workspace @tooling/github tooling-checks --only typecheck
 */
import { spawnCommandWith } from '@tooling/lib/processes';

import { GitClient } from '../../../client/index.mts';
import { changedFiles, ownerOnlyFilesOf } from '../../changed-files.mts';
import { RepoRoot } from '../../graph.mts';

import { main } from './main.mts';

process.exitCode = main({
  argv: process.argv.slice(2),
  changedFiles,
  output: {
    error: text => process.stderr.write(text),
    out: text => process.stdout.write(text),
  },
  ownerOnlyFiles: ownerOnlyFilesOf,
  root: RepoRoot,
  run: spawnCommandWith(process.env),
  uncommittedFiles: () => GitClient.at({ cwd: RepoRoot }).getUncommittedPathsAt(RepoRoot),
});

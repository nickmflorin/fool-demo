/**
 * Rescues the work of a branch's worktree: it pushes the commits origin lacks and snapshots
 * uncommitted work to a ref under `refs/rescue/`. Where a session is writing on the branch, it
 * records a checkpoint request on the branch's coordination ledger instead and rescues nothing.
 * Listing prints the rescue refs.
 *
 * Arguments:
 *
 * - `<target>`: the branch to rescue, or `list` to list rescue refs
 * - `[branch]`: with `list`, the one branch whose rescue refs are listed
 * - `--session <id>`: the id of the session asking, which a rescue needs
 *
 * @example
 * yarn workspace @tooling/agents sessions:rescue feat/export-csv --session <id>
 *
 * @example
 * yarn workspace @tooling/agents sessions:rescue list
 *
 * @example
 * yarn workspace @tooling/agents sessions:rescue list feat/export-csv
 */
import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';
import { BranchCoordination, LiveSessions, WorktreeRescue } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());
const PrimaryCheckoutRoot = mainCheckoutOf(CheckoutRoot) ?? CheckoutRoot;
const Git = GitClient.at({ cwd: CheckoutRoot });
const Now = DateTime.utc();

process.exitCode = main(process.argv.slice(2), {
  coordinationOf: branch =>
    BranchCoordination.at({ branch, now: () => Now, primaryCheckoutRoot: PrimaryCheckoutRoot }),
  git: Git,
  home: homedir(),
  now: Now,
  output: console,
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
  rescue: WorktreeRescue.of({
    git: Git,
    stamp: () => new Date().toISOString().replaceAll(/[-:.]/g, ''),
  }),
});

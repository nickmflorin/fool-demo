/**
 * Brings the local worktree of a pull request's branch level with origin, resetting it only where
 * it holds no uncommitted work, no unpushed commit and no live session.
 *
 * Arguments:
 *
 * - `<branch>`: the pull request's branch whose local worktree is brought level.
 * - `--session <id>`: the id of the calling session.
 * - `--dry-run`: reports the decision and changes nothing.
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:sync-worktree feat/export \
 *     --session your_session_id_here
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:sync-worktree feat/export \
 *     --session your_session_id_here --dry-run
 */
import { homedir } from 'node:os';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';
import { LiveSessions } from '@tooling/monorepo/model';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), {
  git: GitClient.at({ cwd: workTreeRootOf(process.cwd()) }),
  home: homedir(),
  now: DateTime.now(),
  output: console,
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
});

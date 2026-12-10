/**
 * Stops and removes a background session the orchestrator started, found by its name.
 *
 * Arguments:
 *
 * - `--name <name>`: the background session to close, as `pr-<number>-<operation>`.
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:close-session --name pr-1234-review
 */
import { homedir } from 'node:os';

import { workTreeRootOf } from '@tooling/github/checkouts';
import { spawnCommandWith } from '@tooling/lib/processes';
import { LiveSessions } from '@tooling/monorepo/model';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), workTreeRootOf(process.cwd()), {
  readAllSessions: () => LiveSessions.readFromCli({ home: homedir(), includeCompleted: true }),
  readLiveSessions: () => LiveSessions.readFromCli({ home: homedir() }),
  runner: { run: spawnCommandWith(process.env) },
});

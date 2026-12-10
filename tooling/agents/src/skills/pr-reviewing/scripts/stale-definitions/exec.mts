/**
 * Prints each review agent whose loaded definition differs from the one in the current checkout, as
 * a line holding its name, a tab, the kind of difference, a tab and the path of the current
 * definition.
 *
 * @example yarn workspace @tooling/agents pr-reviewing:stale-definitions
 */
import { homedir } from 'node:os';
import { join } from 'node:path';

import { invocationDir } from '@larder/node-lib/cli';

import { main } from './main.mts';

process.exitCode = main({
  invocationDirectory: invocationDir(process.env, process.cwd()),
  projectsDirectory: join(homedir(), '.claude', 'projects'),
  sessionId: process.env.CLAUDE_CODE_SESSION_ID,
});

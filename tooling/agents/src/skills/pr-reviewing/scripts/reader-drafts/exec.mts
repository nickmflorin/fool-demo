import { homedir } from 'node:os';
import { join } from 'node:path';

import { invocationDir } from '@larder/node-lib/cli';

import { reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { main } from './main.mts';

const sessionId = process.env.CLAUDE_CODE_SESSION_ID;

process.exitCode = main(process.argv.slice(2), {
  projectsDirectory: join(homedir(), '.claude', 'projects'),
  sessionIds:
    sessionId === undefined || sessionId === ''
      ? null
      : reviewProcedureLogOf(sessionId).readerSessionIds,
  workingDirectory: invocationDir(process.env, process.cwd()),
});

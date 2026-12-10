import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

import { DateTime } from 'luxon';
import { mainCheckoutOf } from '@tooling/github/checkouts/roots';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { LiveSessions, Repository } from '@tooling/monorepo/model';

import { isReviewInProgress, reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { main } from './main.mts';

const CheckoutRepository = Repository.current();

const SessionId = process.env.CLAUDE_CODE_SESSION_ID ?? '';

process.exitCode = await main(process.argv.slice(2), {
  callerDirectory: process.env.INIT_CWD ?? process.cwd(),
  config: {
    environment: process.env,
    importModule: file => import(pathToFileURL(file).href),
    mainCheckoutRoot: mainCheckoutOf(CheckoutRepository.root),
  },
  environment: { home: homedir(), sessionId: SessionId },
  git: GitClient.at({ cwd: CheckoutRepository.root }),
  github: GitHubClient.at({ cwd: CheckoutRepository.root }),
  now: DateTime.now(),
  readLiveSessions: home => LiveSessions.readFromCli({ home }),
  recordEvent: event => {
    if (SessionId !== '' && isReviewInProgress(SessionId)) {
      reviewProcedureLogOf(SessionId).record(event);
    }
  },
  repository: CheckoutRepository,
  root: CheckoutRepository.root,
});

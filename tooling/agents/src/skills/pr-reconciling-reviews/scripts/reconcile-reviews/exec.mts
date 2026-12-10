import { join } from 'node:path';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { Paths } from '@tooling/monorepo/config/paths';
import { DiskLedgerStore, isProcessAlive } from '@tooling/monorepo/model/github/reviews/ledger';

import { main } from './main.mts';

const root = workTreeRootOf(process.cwd());
const now = (): DateTime => DateTime.utc();

process.exitCode = main(process.argv.slice(2), {
  dependencies: {
    git: GitClient.at({ cwd: root }),
    github: GitHubClient.at({ cwd: root }),
    ledger: {
      now,
      sessionId: process.env.CLAUDE_CODE_SESSION_ID ?? `reconcile-reviews-${process.pid}`,
      store: DiskLedgerStore.at(join(root, Paths.store.data.path), {
        isProcessAlive,
        now,
        processId: process.pid,
      }),
    },
  },
});

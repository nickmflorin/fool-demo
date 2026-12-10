import { spawn } from 'node:child_process';
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { messageOf } from '@larder/node-lib/errors';
import { GitClient } from '@tooling/github/client';
import type { Hook } from '@tooling/lib/claude-hooks';
import { settingOr, stringField } from '@tooling/lib/claude-hooks';
import { HookMode } from '@tooling/monorepo/config/hooks';
import { Paths } from '@tooling/monorepo/config/paths';
import type { GitHubRepository } from '@tooling/monorepo/model';
import {
  DiskLedgerStore,
  isProcessAlive,
  ReviewLedgers,
} from '@tooling/monorepo/model/github/reviews/ledger';
import { ReviewWriteCalls } from '@tooling/monorepo/model/github/tool-calls';

import { originRepositoryOf } from '../../../pr-submitting-review/command-options.mts';

/**
 * Defines a function that starts a reconcile worker in a working directory from its argument list,
 * which begins with the script path.
 */
export type WorkerLauncher = (workerArguments: readonly string[], cwd: string) => void;

const ReconcileScript =
  'tooling/agents/src/skills/pr-reconciling-reviews/scripts/reconcile-reviews/exec.mts';

const ledgersOf = (checkoutRoot: string, repository: GitHubRepository): ReviewLedgers => {
  const now = (): DateTime => DateTime.utc();
  return ReviewLedgers.at(
    {
      now,
      sessionId: process.env.CLAUDE_CODE_SESSION_ID ?? `reconcile-review-ledgers-${process.pid}`,
      store: DiskLedgerStore.at(join(checkoutRoot, Paths.store.data.path), {
        isProcessAlive,
        now,
        processId: process.pid,
      }),
    },
    repository,
  );
};

const pullRequestArgumentsOf = (pullRequests: Iterable<number>): string[] =>
  [...pullRequests].flatMap(pullRequest => ['--pull-request', String(pullRequest)]);

const launchDetached: WorkerLauncher = (workerArguments, cwd) => {
  const worker = spawn(process.execPath, [...workerArguments], {
    cwd,
    detached: true,
    env: process.env,
    stdio: 'ignore',
  });
  worker.on('error', error => {
    process.stderr.write(
      `reconcile-review-ledgers could not start its worker: ${messageOf(error)}\n`,
    );
  });
  worker.unref();
};

/**
 * Builds the hook that starts a worker through the given launcher, in the checkout root, to
 * reconcile the pull requests whose ledgers a review write touched, and the pull requests whose
 * ledgers are stale at session start.
 */
export const reconcileHookWith =
  (launch: WorkerLauncher): Hook =>
  (payload, { checkoutRoot, mode }) => {
    if (settingOr(mode, HookMode.Warn) === HookMode.Off) {
      return null;
    }
    const script = join(checkoutRoot, ReconcileScript);
    switch (stringField(payload, 'hook_event_name')) {
      case 'PostToolUse': {
        const calls = ReviewWriteCalls.in(payload);
        if (calls.isEmpty) {
          return null;
        }
        const repository = originRepositoryOf(GitClient.at({ cwd: checkoutRoot }));
        if (repository === null) {
          return null;
        }
        const pullRequests = new Set(
          ledgersOf(checkoutRoot, repository)
            .holding(calls.ledgerKeysIn(repository))
            .flatMap(key =>
              key.owner === repository.owner && key.repository === repository.repository
                ? [key.pullRequest]
                : [],
            ),
        );
        if (pullRequests.size > 0) {
          launch([script, ...pullRequestArgumentsOf(pullRequests)], checkoutRoot);
        }
        return null;
      }
      case 'SessionStart': {
        const repository = originRepositoryOf(GitClient.at({ cwd: checkoutRoot }));
        if (repository === null) {
          return null;
        }
        const stale = ledgersOf(checkoutRoot, repository).staleAt({});
        if (stale.length > 0) {
          launch(
            [script, ...pullRequestArgumentsOf(stale.map(key => key.pullRequest))],
            checkoutRoot,
          );
        }
        return null;
      }
      default:
        return null;
    }
  };

export const hook: Hook = reconcileHookWith(launchDetached);

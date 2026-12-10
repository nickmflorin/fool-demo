/**
 * Reconciles a pull request's review ledger with GitHub and creates, holds or submits one review
 * round, printing the submission's report as JSON.
 *
 * Arguments:
 *
 * - `--pull-request <number>`: names the pull request whose review is submitted.
 * - `--mode <mode>`: sets the kind of review the round runs, one of {@link RoundMode}.
 * - `--selection-file <path>`: names the JSON file holding the provenance of the rules the round
 *   reviewed against, or `-` for standard input. It is left out where the review's rules check was
 *   off, and the round then records zero loaded rules.
 * - `--items-file <path>`: names the JSON file holding the round's feedback items, or `-` for
 *   standard input.
 * - `--post <mode>`: sets how the review reaches GitHub, one of {@link PostMode}, in place of the
 *   default the pull request's state sets.
 * - `--event <event>`: names the event a submitted review carries, one of {@link ReviewEvent}.
 * - `--repository <owner/name>`: names the repository, in place of the one the origin remote names.
 * - `--force`: submits past a review the pull request's state would otherwise hold.
 * - `--confirmed-absent`: confirms that an earlier post, of unknown outcome or a pending review
 *   recorded as posted, is not on GitHub.
 * - `--confirmed-event <event>`: names the event the developer confirmed in answer to an ask, one
 *   of {@link ReviewEvent}, which a submitted review carries over the one the plan derives.
 *
 * @example
 * yarn workspace @tooling/agents submit-review --pull-request 12 --mode peer \
 *   --selection-file selection.json --items-file items.json
 *
 * @example
 * yarn workspace @tooling/agents submit-review --pull-request 12 --mode peer \
 *   --selection-file selection.json --items-file items.json --confirmed-event APPROVE
 *
 * @example
 * yarn workspace @tooling/agents submit-review --pull-request 12 --mode self \
 *   --selection-file - --post submit --event COMMENT --repository owner/name \
 *   --force --confirmed-absent
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { Paths } from '@tooling/monorepo/config/paths';
import { DiskLedgerStore, isProcessAlive } from '@tooling/monorepo/model/github/reviews/ledger';
import { GitHubWriteCooldown } from '@tooling/monorepo/model/github/write-cooldown';

import { StdinPath } from './constants.mts';
import { SubmitReviewInputError } from './errors.mts';
import { main } from './main.mts';

const root = workTreeRootOf(process.cwd());
const now = (): DateTime => DateTime.utc();

process.exitCode = main(process.argv.slice(2), {
  dependencies: {
    cwd: root,
    git: GitClient.at({ cwd: root }),
    github: GitHubClient.at({
      cooldown: GitHubWriteCooldown.at({ checkoutRoot: root, now }),
      cwd: root,
    }),
    ledger: {
      now,
      sessionId: process.env.CLAUDE_CODE_SESSION_ID ?? `submit-review-${process.pid}`,
      store: DiskLedgerStore.at(join(root, Paths.store.data.path), {
        isProcessAlive,
        now,
        processId: process.pid,
      }),
    },
  },
  readText: path => {
    try {
      return {
        data: readFileSync(
          path === StdinPath ? 0 : resolve(process.env.INIT_CWD ?? process.cwd(), path),
          'utf8',
        ),
      };
    } catch (error: unknown) {
      return {
        error: new SubmitReviewInputError({
          cause: error,
          detail: error instanceof Error ? error.message : 'the file could not be read.',
          path,
        }),
      };
    }
  },
});

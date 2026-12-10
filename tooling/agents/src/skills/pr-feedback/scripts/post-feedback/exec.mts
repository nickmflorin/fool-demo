/**
 * Posts a conversation comment, a reply or an edit on a pull request through the recorded route.
 *
 * Arguments:
 *
 * - `<command>`: names what to post, one of `comment`, `edit` or `reply`.
 * - `--pull-request <number>`: names the pull request the post belongs to. It is required.
 * - `--comment <id>`: names the comment a reply answers or an edit changes.
 * - `--review <id>`: used with the edit command, names the review whose body the edit rewrites. It
 *   cannot be combined with `--comment` or `--kind`, and it never needs `--confirmed-absent`.
 * - `--kind <kind>`: names the kind of comment an edit changes, `issue` or `review`.
 * - `--answers <id>`: used with the comment command, names the feedback item the comment answers,
 *   which its agent reply marker records. The edit and reply commands refuse it.
 * - `--body <text>`: gives the body to post.
 * - `--body-file <path>`: names a file holding the body, or `-` for standard input.
 * - `--confirmed-absent`: confirms that an earlier post of unknown outcome did not land, so it is
 *   posted again.
 * - `--repository <owner/name>`: names the repository, in place of the one the origin remote names.
 *
 * @example
 * yarn workspace @tooling/agents post-feedback reply --pull-request 123 --comment 456 \
 *   --body-file reply.md
 *
 * @example
 * yarn workspace @tooling/agents post-feedback edit --pull-request 123 --comment 456 \
 *   --kind review --body "Corrected text."
 *
 * @example
 * yarn workspace @tooling/agents post-feedback edit --pull-request 123 --review 789 \
 *   --body-file body.md
 *
 * @example
 * yarn workspace @tooling/agents post-feedback comment --pull-request 123 --body-file - \
 *   --repository owner/name --confirmed-absent
 *
 * @example
 * yarn workspace @tooling/agents post-feedback comment --pull-request 123 \
 *   --answers review:789:F3 --body "Fixed in the latest push."
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { DateTime } from 'luxon';
import { stdout } from '@larder/node-lib/output/stdout';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { gitHubRepositoryOf } from '@tooling/github/pull-requests/references';
import { Paths } from '@tooling/monorepo/config/paths';
import { DiskLedgerStore, isProcessAlive } from '@tooling/monorepo/model/github/reviews/ledger';
import { PostingRoute, ReviewPostingRoute } from '@tooling/monorepo/model/github/reviews/posting';
import { GitHubWriteCooldown } from '@tooling/monorepo/model/github/write-cooldown';

import { reviewProcedureLogOf } from '../../../pr-reviewing/index.mts';

import { StdinBodyPath } from './constants.mts';
import { PostFeedbackUnreadableBodyError } from './errors.mts';
import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());
const CheckoutGit = GitClient.at({ cwd: CheckoutRoot });
const OriginUrl = CheckoutGit.getOriginUrl();
const now = (): DateTime => DateTime.utc();
const ReviewSessionId = process.env.CLAUDE_CODE_SESSION_ID;

const RouteOptions = {
  client: GitHubClient.at({
    cooldown: GitHubWriteCooldown.at({ checkoutRoot: CheckoutRoot, now }),
    cwd: CheckoutRoot,
  }),
  cwd: CheckoutRoot,
  ledger: {
    now,
    sessionId: process.env.CLAUDE_CODE_SESSION_ID ?? `pr-feedback-${process.pid}`,
    store: DiskLedgerStore.at(join(CheckoutRoot, Paths.store.data.path), {
      isProcessAlive,
      now,
      processId: process.pid,
    }),
  },
};

process.exitCode = main(process.argv.slice(2), {
  originRepository: OriginUrl === null ? null : gitHubRepositoryOf(OriginUrl),
  readBody: path => {
    try {
      return {
        data: readFileSync(
          path === StdinBodyPath ? 0 : resolve(process.env.INIT_CWD ?? process.cwd(), path),
          'utf8',
        ),
      };
    } catch (error: unknown) {
      return { error: new PostFeedbackUnreadableBodyError({ cause: error, path }) };
    }
  },
  recordPostedComment: options => {
    if (ReviewSessionId === undefined || ReviewSessionId === '') {
      return;
    }
    try {
      reviewProcedureLogOf(ReviewSessionId).recordPostedComment({
        ...options,
        startedAt: DateTime.now().toUTC().toISO(),
      });
    } catch (error: unknown) {
      stdout.warn('The posted comment was not recorded in the review procedure log.', {
        cause: error,
      });
    }
  },
  reviewRoute: ReviewPostingRoute.at(RouteOptions),
  route: PostingRoute.at(RouteOptions),
});

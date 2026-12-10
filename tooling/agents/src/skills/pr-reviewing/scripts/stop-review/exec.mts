/**
 * Stops a pull request review whose reader could not be recovered: writes the stopped-review
 * record, its notice, the reader files and a handoff, records the stop in the session's review
 * procedure log, and prints the `pr-feedback comment` call that posts the notice.
 *
 * Arguments:
 * - `<directory>`: the directory the review wrote its chunk files and plans to.
 * - `--pull <number>`: the pull request whose review stopped.
 * - `--head <sha>`: the full 40-character sha of the head the review was pinned to.
 * - `--cause <cause>`: why the review stopped, one of the causes {@link StoppedReviewCause} names.
 * - `--corpus <list>`: the corpora the review wrote as chunk files, as one comma-separated list
 *   named once, and omitted where it wrote none.
 * - `--reader <name>=<agentId>`: a reader name and the agent that read under it, named once for
 *   each reader. At least one `--corpus` or `--reader` is required.
 * - `--failed <names>`: the readers whose report was bad, as one comma-separated list, each owed as
 *   having no report, and omitted where none failed.
 * - `--correctness <path>`: the file holding the correctness source's returned text, where the
 *   source returned.
 *
 * @example
 * yarn workspace @tooling/agents pr-reviewing:stop-review "$PWD/review-corpus" --pull 1234 \
 *   --head 0123456789abcdef0123456789abcdef01234567 --cause coverage --corpus rules \
 *   --reader lead=lead_agent_id --reader slice-1=slice_agent_id
 *
 * @example
 * yarn workspace @tooling/agents pr-reviewing:stop-review "$PWD/review-corpus" --pull 1234 \
 *   --head 0123456789abcdef0123456789abcdef01234567 --cause report \
 *   --reader lead=lead_agent_id --failed lead --correctness "$PWD/review-corpus/correctness.md"
 */
import { homedir } from 'node:os';
import { join } from 'node:path';

import { DateTime } from 'luxon';
import { invocationDir } from '@larder/node-lib/cli';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient } from '@tooling/github/client';

import { reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());
const MainCheckoutRoot = mainCheckoutOf(CheckoutRoot);

process.exitCode = main(process.argv.slice(2), {
  branch: GitClient.at({ cwd: CheckoutRoot }).getBranchByWorktree().get(CheckoutRoot) ?? null,
  checkoutRoot: CheckoutRoot,
  logOf: reviewProcedureLogOf,
  now: DateTime.now(),
  primaryCheckoutRoot: MainCheckoutRoot ?? CheckoutRoot,
  projectsDirectory: join(homedir(), '.claude', 'projects'),
  sessionId: process.env.CLAUDE_CODE_SESSION_ID,
  workingDirectory: invocationDir(process.env, process.cwd()),
  worktree: MainCheckoutRoot === null ? null : CheckoutRoot,
});

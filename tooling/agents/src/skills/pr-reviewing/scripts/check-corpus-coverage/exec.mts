/**
 * Checks, from the transcripts of every session the review names, that each reader of a pull
 * request review was launched for that pull request after its plan was written, read every chunk
 * file its plan assigns it whole and did not compact, and records the coverage in the session's
 * review procedure log where it is complete.
 *
 * Each rule-library file a plan assigns a reader beside its chunks is required in the checkout the
 * command is run from, whichever checkout wrote the plan.
 *
 * A relative `<directory>` resolves against the agents workspace rather than the directory the
 * command was typed in, because the root script runs through `yarn workspace`, which runs it from
 * the workspace's directory. The directory is therefore passed as an absolute path.
 *
 * Arguments:
 * - `<directory>`: the absolute path of the directory the review wrote its chunk files and plan
 *   files to.
 * - `--pull <number>`: the pull request under review, which each reader's launch prompt must name
 *   and the recorded coverage names.
 * - `--corpus <list>`: the corpora the review wrote as chunk files, comma-separated from `rules`,
 *   `focus` and `grounded`, or `none` where it wrote none.
 * - `--reader <name>=<agentId>`: a reader name, `lead`, `lead-<n>` (the lead of pull request `<n>`
 *   in a run), `tests`, `slice-<n>` or `tests-slice-<n>`, and the agent that read under it. It is
 *   named once for each reader.
 *
 * @example
 * yarn rules:coverage "$PWD/review-corpus" --pull 1234 --corpus rules,focus \
 *   --reader lead=lead_agent_id
 *
 * @example
 * yarn rules:coverage "$PWD/review-corpus" --pull 1234 --corpus rules \
 *   --reader lead=lead_agent_id --reader slice-1=slice_agent_id
 *
 * @example
 * yarn rules:coverage "$PWD/review-corpus" --pull 1234 --corpus none --reader lead=lead_agent_id
 */
import { homedir } from 'node:os';
import { join } from 'node:path';

import { invocationDir } from '@larder/node-lib/cli';
import { workTreeRootOf } from '@tooling/github/checkouts';

import { reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { runCorpusCoverageCommand } from './command.mts';

process.exitCode = runCorpusCoverageCommand(process.argv.slice(2), {
  checkoutRoot: workTreeRootOf(process.cwd()),
  logOf: reviewProcedureLogOf,
  projectsDirectory: join(homedir(), '.claude', 'projects'),
  sessionId: process.env.CLAUDE_CODE_SESSION_ID,
  workingDirectory: invocationDir(process.env, process.cwd()),
});

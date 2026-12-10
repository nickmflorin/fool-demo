/**
 * Composes a pull request's review from its rules, lens and correctness parts, writes the composed
 * items to the file `submit-review --items-file` reads, records the composition in the session's
 * review procedure log, and prints the composed review without posting it. The review's event is
 * held at `REQUEST_CHANGES` while an earlier round's fix or blocking finding sits on a thread still
 * unresolved, as GitHub and the review ledger record them.
 *
 * Arguments:
 *
 * - `--pull-request <number>`: the pull request whose review is composed
 * - `--output-file <path>`: the file the composed feedback items are written to
 * - `--rules-file <path>`: a JSON file holding the rules part, or `-` for standard input
 * - `--lenses-file <path>`: a JSON file holding the lens part, or `-` for standard input
 * - `--correctness-file <path>`: a JSON file holding the correctness part as typed drafts, or `-`
 *   for standard input
 * - `--rules-status <status>`: how the rules part ended, `returned`, `turned-off` or `failed`
 * - `--lenses-status <status>`: how the lens part ended, `returned`, `turned-off` or `failed`
 * - `--correctness-status <status>`: how the correctness part ended, `returned`, `turned-off` or
 *   `failed`
 * - `--requested-file <path>`: a JSON file holding typed drafts the developer asked for directly,
 *   which join a returned correctness part as the developer's request, or `-` for standard input
 * - `--defects-source <name>`: the source that filled the correctness part
 * - `--lead-file <path>`: a markdown file holding the review's lead section, or `-` for standard
 *   input
 *
 * A part whose status is not given has returned where its file is named, and is turned off where
 * it is not. A part that failed or was turned off may name a file, which must hold no items, and
 * at most one file may be `-`, since standard input can be read once.
 *
 * @example
 * yarn workspace @tooling/agents compose-review --pull-request 1234 --output-file items.json \
 *   --rules-file rules.json --lenses-file lenses.json --correctness-file correctness.json \
 *   --defects-source correctness-agent
 *
 * @example
 * cat lenses.json | yarn workspace @tooling/agents compose-review --pull-request 1234 \
 *   --output-file items.json --rules-file rules.json --rules-status returned --lenses-file - \
 *   --lenses-status returned --correctness-status failed
 *
 * @example
 * yarn workspace @tooling/agents compose-review --pull-request 1234 --output-file items.json \
 *   --rules-file rules.json --lenses-status turned-off --correctness-file empty.json \
 *   --correctness-status turned-off
 *
 * @example
 * yarn workspace @tooling/agents compose-review --pull-request 1234 --output-file items.json \
 *   --rules-file rules.json --correctness-file correctness.json --requested-file requested.json
 *
 * @example
 * yarn workspace @tooling/agents compose-review --pull-request 1234 --output-file items.json \
 *   --rules-file rules.json --lenses-file lenses.json --lead-file lead.md
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { CorrectnessProvenance, SessionTranscript } from '@tooling/monorepo/model';
import { ReviewLedger } from '@tooling/monorepo/model/github/reviews/ledger';

import { reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { StdinPath } from './constants.mts';
import { ComposeReviewFileError } from './errors.mts';
import { main } from './main.mts';

const callerDirectory = process.env.INIT_CWD ?? process.cwd();

const root = workTreeRootOf(process.cwd());

const fileErrorOf = (error: unknown, path: string): ComposeReviewFileError =>
  new ComposeReviewFileError({
    cause: error,
    detail: error instanceof Error ? error.message : 'the file could not be used.',
    path,
  });

const sessionId = process.env.CLAUDE_CODE_SESSION_ID;

process.exitCode = main(process.argv.slice(2), {
  correctnessProvenance: () =>
    sessionId === undefined || sessionId === ''
      ? null
      : CorrectnessProvenance.ofTranscripts(
          SessionTranscript.forSessions({
            projectsDirectory: join(homedir(), '.claude', 'projects'),
            sessionIds: reviewProcedureLogOf(sessionId).readerSessionIds,
          }),
        ),
  git: GitClient.at({ cwd: root }),
  github: GitHubClient.at({ cwd: root }),
  readLedger: key => ReviewLedger.readForOrUnreadable({ checkoutRoot: root, key }),
  readText: path => {
    try {
      return {
        data: readFileSync(path === StdinPath ? 0 : resolve(callerDirectory, path), 'utf8'),
      };
    } catch (error: unknown) {
      return { error: fileErrorOf(error, path) };
    }
  },
  recordComposed: options => {
    if (sessionId === undefined || sessionId === '') {
      return false;
    }
    reviewProcedureLogOf(sessionId).recordComposed(options);
    return true;
  },
  writeText: ({ path, text }) => {
    const resolved = resolve(callerDirectory, path);
    try {
      writeFileSync(resolved, text, 'utf8');
      return { data: resolved };
    } catch (error: unknown) {
      return { error: fileErrorOf(error, path) };
    }
  },
});

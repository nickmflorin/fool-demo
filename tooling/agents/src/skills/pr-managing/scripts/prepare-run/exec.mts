/**
 * Prepares the reviews of several pull requests as one run, writing each pull request's review
 * files and the run's shared corpora under one output directory, and prints the readers to
 * dispatch.
 *
 * Arguments:
 *
 * - `<numbers...>`: the pull requests to review together, in the order the run lists them
 * - `--out <dir>`: the directory the review files and the corpora are written to
 * - `--mode <request>`: the review mode the request named
 * - `--checks <list>`: the checks the reviews run, the others being off
 * - `--tests <spec>`: the test files each check reads
 * - `--lenses <mode>`: how the lenses are read
 * - `--refutation <on|off>`: whether the findings are put through refutation
 * - `--fall-back`: takes the fallback value of every setting the config leaves to ask
 * - `--member <number>:<option>=<value>`: sets one of `checks`, `tests`, `lenses` and `refutation`
 *   for one pull request of the run, replacing the run's value of that option; repeatable
 * - `--include <codes>`: the rules the selection adds
 * - `--exclude <codes>`: the rules the selection leaves out
 * - `--preset <names>`: the presets the selection resolves against
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:prepare-run 4730 4731 --out review-run
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:prepare-run 4730 4731 --out review-run --mode peer
 *     --checks rules,lenses --tests rules:none,lenses:all --lenses inline --refutation off
 *     --fall-back
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:prepare-run 4730 4731 --out review-run
 *     --tests rules:all --member 4730:tests=none --member 4731:refutation=off
 *
 * @example
 *   yarn workspace @tooling/agents pr-managing:prepare-run 4730 4731 --out review-run
 *     --include security --exclude correctness.react --preset react
 */
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

import { DateTime } from 'luxon';
import { mainCheckoutOf } from '@tooling/github/checkouts/roots';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { LiveSessions, Repository } from '@tooling/monorepo/model';

import { isReviewInProgress, reviewProcedureLogOf } from '../../../pr-reviewing/index.mts';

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

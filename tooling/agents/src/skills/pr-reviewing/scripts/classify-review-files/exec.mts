/**
 * Classifies the files a review's revision range changed as unreviewable, test or production
 * files, writes the classification, the resolved checks and the files and diff each check reads to
 * a directory, records in the review procedure log of a session with a review in progress which
 * readers are due, and prints the summary. On request it also proposes the lowest-risk paths to
 * leave unreviewed until the diff and the main reader's rules plan fit what the reader ceiling
 * admits, and it records the review's passes where a change is too large for one review.
 *
 * The command refuses to run while the review config leaves a setting to be chosen that no flag
 * answers, unless `--fall-back` is passed.
 *
 * Arguments:
 *
 * - `--base <sha>`: the base commit of the range the review reads
 * - `--head <sha>`: the head commit of the range the review reads
 * - `--out <dir>`: the directory the classification files are written to
 * - `--checks <list>`: a comma list of `rules`, `lenses` and `correctness`, naming the checks this
 *   review runs, with the others off
 * - `--tests <spec>`: the test files each check reads, either one of `none`, `triggered` and `all`
 *   for every check, or comma-separated `check:scope` pairs for the named checks alone
 * - `--lenses <mode>`: how the lenses are read, `inline` or `agents`
 * - `--refutation <on|off>`: whether the findings are put through refutation
 * - `--cut-file <path>`: a file of paths, one per line, cut from the review to fit its size ceiling
 * - `--delta-file <path>`: a file of paths, one per line, naming the only changed files in scope of
 *   the review
 * - `--propose-cut <path>`: the file the proposed cut is written to, one path per line, lowest risk
 *   first, ready to pass to `--cut-file`
 * - `--fit-bytes <bytes>`: an override, in bytes, of the size the proposed cut aims at, which is
 *   otherwise what the reader ceiling admits, passed only with `--propose-cut`
 * - `--pass-file <path>`: the record of the review's passes, read for this head and appended with
 *   this run's pass, where a finished or capped record starts no pass
 * - `--fall-back`: gives every setting the config leaves to be chosen, and no flag answers, its
 *   fallback value, for a session that cannot ask the developer
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head HEAD \
 *   --out review-files
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head HEAD \
 *   --out review-files --checks rules,correctness --tests rules:none,correctness:all
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head HEAD \
 *   --out review-files --tests triggered --lenses agents --refutation on
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head HEAD \
 *   --out review-files --cut-file review-cut.txt --fall-back
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head HEAD \
 *   --out review-files --delta-file review-delta.txt
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head HEAD \
 *   --out review-files --propose-cut review-cut.txt
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head HEAD \
 *   --out review-files --propose-cut review-cut.txt --fit-bytes 150000
 *
 * @example
 * yarn workspace @tooling/agents classify-review-files --base origin/main --head <sha> \
 *   --out review-files --propose-cut cut.txt --pass-file passes.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { GitClient } from '@tooling/github/client';
import { Repository, ReviewRangeClassifications } from '@tooling/monorepo/model';

import { loadCheckoutReviewPresets } from '../../../../rules/index.mts';
import { isReviewInProgress, reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { ClassificationOutputError } from './errors.mts';
import { main } from './main.mts';

const CallerDirectory = process.env.INIT_CWD ?? process.cwd();

const CheckoutRepository = Repository.current();

const SessionId = process.env.CLAUDE_CODE_SESSION_ID;

process.exitCode = await main(process.argv.slice(2), {
  classify: source =>
    ReviewRangeClassifications.between({
      ...source,
      git: GitClient.at({ cwd: CheckoutRepository.root }),
    }),
  loadConfig: () => loadCheckoutReviewPresets({ env: process.env, root: CheckoutRepository.root }),
  readText: path => {
    try {
      return { data: readFileSync(resolve(CallerDirectory, path), 'utf8') };
    } catch (error: unknown) {
      return {
        error:
          error instanceof Error
            ? error
            : new Error(`${path} could not be read.`, { cause: error }),
      };
    }
  },
  recordClassification: event => {
    if (SessionId !== undefined && SessionId !== '' && isReviewInProgress(SessionId)) {
      reviewProcedureLogOf(SessionId).record(event);
    }
  },
  resolvePath: path => resolve(CallerDirectory, path),
  root: CheckoutRepository.root,
  writeText: ({ path, text }) => {
    const resolved = resolve(CallerDirectory, path);
    try {
      mkdirSync(dirname(resolved), { recursive: true });
      writeFileSync(resolved, text, 'utf8');
      return { data: resolved };
    } catch (error: unknown) {
      return {
        error: new ClassificationOutputError({
          cause: error,
          detail: error instanceof Error ? error.message : 'the file could not be written.',
          path,
        }),
      };
    }
  },
});

/**
 * Writes the rule selection a review was bundled against to the selection file
 * `submit-review --selection-file` reads.
 *
 * Arguments:
 *
 * - `--changed-files <path>`: the changed-file list the review bundled its rules for, one path per
 *   line, or `-` for standard input
 * - `--classification <path>`: the classification file the review bundled its rules for, which
 *   `classify-review-files` wrote, in place of `--changed-files`
 * - `--none`: writes the empty selection of a review whose rules check is off, in place of
 *   `--changed-files` and `--classification`, and beside no selection list
 * - `--output-file <path>`: the file the selection is written to
 * - `--include <codes>`: the classification tags the review bundle was given with `--include`
 * - `--exclude <codes>`: the classification tags the review bundle was given with `--exclude`
 * - `--preset <names>`: the review presets the review bundle was given with `--preset`
 *
 * @example
 * yarn workspace @tooling/agents write-review-selection --changed-files changed.txt \
 *   --output-file selection.json
 *
 * @example
 * git diff --name-only origin/main...HEAD | yarn workspace @tooling/agents write-review-selection \
 *   --changed-files - --output-file selection.json --include style --exclude process --preset lean
 *
 * @example
 * yarn workspace @tooling/agents write-review-selection --classification classification.json \
 *   --output-file selection.json
 *
 * @example
 * yarn workspace @tooling/agents write-review-selection --none --output-file selection.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { libraryEntries, Repository, ReviewFileClassifications } from '@tooling/monorepo/model';

import { loadCheckoutReviewPresets } from '../../../../rules/index.mts';

import { StdinPath } from './constants.mts';
import { ReviewSelectionFileError } from './errors.mts';
import { main } from './main.mts';

const callerDirectory = process.env.INIT_CWD ?? process.cwd();

const repository = Repository.current();

const fileErrorOf = (error: unknown, path: string): ReviewSelectionFileError =>
  new ReviewSelectionFileError({
    cause: error,
    detail: error instanceof Error ? error.message : 'the file could not be used.',
    path,
  });

process.exitCode = await main(process.argv.slice(2), {
  entries: () => libraryEntries(repository.root),
  loadPresets: () => loadCheckoutReviewPresets({ env: process.env, root: repository.root }),
  readClassification: path => ReviewFileClassifications.read(resolve(callerDirectory, path)),
  readText: path => {
    try {
      return {
        data: readFileSync(path === StdinPath ? 0 : resolve(callerDirectory, path), 'utf8'),
      };
    } catch (error: unknown) {
      return { error: fileErrorOf(error, path) };
    }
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

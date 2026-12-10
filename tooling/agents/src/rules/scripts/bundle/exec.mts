/**
 * Prints the `.rule-library` files that attach to a changed-file list, or to the files one reader
 * of a review reads, as one stream.
 *
 * A full bundle exceeds the harness's inline cap, so a reader takes the manifest first and then one
 * chunk per call.
 *
 * Arguments:
 * - `<changed-file>`: a repository-relative path to select rules for. At least one is required
 *   unless `--classification` names the files.
 * - `-`: reads the changed-file list from stdin, and cannot be combined with paths.
 * - `--classification <file>`: reads the reviewed files from the classification file that
 *   `classify-review-files` wrote, at a path relative to the working directory, and cannot be
 *   combined with paths or `-`.
 * - `--reader <reader>`: names the reader the rules or lenses are bundled for, `main` by default
 *   for the code files, or `tests` for the test files the rules check reads, or under `--focus` the
 *   test files the lenses read, which takes `--classification`.
 * - `--range-files <file>`: narrows the classification to the files `file` lists, one path per
 *   line, as a follow-up round's range, and takes `--classification`. A listed file the
 *   classification does not hold is refused.
 * - `--run <file>`: plans one rules corpus for the pull requests the run file lists, each with its
 *   classification and its diff at paths relative to the file, and cannot be combined with paths,
 *   `-`, `--classification`, `--range-files`, `--diff`, `--focus` or `--grounded`.
 * - `--split <readers>`: replaces each of the comma-separated slice readers with two readers that
 *   each read half of its rules, and notes the replacement in the manifest.
 * - `--list`: prints the paths of the selected files and no bodies.
 * - `--manifest`: prints the read plan, the chunks and the rules each one carries.
 * - `--chunk <n>`: prints chunk `n` of the plan.
 * - `--write <directory>`: writes every chunk of the plan to its own file in `directory`, named
 *   `rules-<n>.md`, `focus-<n>.md` under `--focus` or `grounded-<n>.md` under `--grounded`, writes
 *   each reader and its files to the matching `<corpus>-plan.json`, and prints the plan.
 * - `--focus`: selects the review lenses instead of the rules, in whichever mode is named.
 * - `--grounded`: selects the rules the selected review lenses are grounded in, each once, instead
 *   of the rules, and cannot be combined with `--focus`.
 * - `--diff <file>`: narrows the lenses declaring `content` to those matching the text the unified
 *   diff in `file` changes. On the rules corpus it narrows only which grounded rules lead a corpus
 *   split between readers.
 * - `--include <codes>`: loads only the rules the comma-separated classification tags select. It
 *   takes one list and is named once.
 * - `--exclude <codes>`: drops the rules the comma-separated classification tags select. It takes
 *   one list and is named once.
 * - `--preset <names>`: applies the comma-separated presets of `pr-workflow.config.mts`, which a
 *   machine overrides or adds to in `pr-workflow.config.local.mts` in its main checkout. It takes
 *   one list and is named once.
 * - `--help`: prints the help text and exits 0 without running.
 *
 * @example
 * yarn rules:bundle app/Panel.tsx docs/wiki/thing.md
 *
 * @example
 * yarn rules:bundle --help
 *
 * @example
 * git diff --name-only origin/main...HEAD | yarn rules:bundle --manifest -
 *
 * @example
 * git diff --name-only origin/main...HEAD | yarn rules:bundle --chunk 1 -
 *
 * @example
 * git diff --name-only origin/main...HEAD | yarn rules:bundle --write review-corpus -
 *
 * @example
 * git diff --name-only origin/main...HEAD | yarn rules:bundle --focus --list -
 *
 * @example
 * git diff --name-only origin/main...HEAD | yarn rules:bundle --focus --diff review.diff --list -
 *
 * @example
 * git diff --name-only origin/main...HEAD | yarn rules:bundle --grounded --write review-corpus -
 *
 * @example
 * yarn rules:bundle --include documentation.prose docs/wiki/thing.md
 *
 * @example
 * yarn rules:bundle --exclude documentation.prose app/Panel.tsx
 *
 * @example
 * yarn rules:bundle --preset react app/Panel.tsx
 *
 * @example
 * yarn rules:bundle --classification classification.json --write review-corpus
 *
 * @example
 * yarn rules:bundle --classification classification.json --reader tests --write review-corpus
 *
 * @example
 * yarn rules:bundle --classification classification.json --range-files range.txt --write corpus
 *
 * @example
 * yarn rules:bundle --classification classification.json --split slice-2 --write review-corpus
 *
 * @example
 * yarn rules:bundle --run run.json --write review-corpus
 */
import { readFileSync } from 'node:fs';

import { stdout } from '@larder/node-lib/output/stdout';
import { Repository } from '@tooling/monorepo/model';

import { runBundleCommand } from './command.mts';

const outcome = await runBundleCommand(process.argv.slice(2), {
  env: process.env,
  readStdin: () => readFileSync(0, 'utf8'),
  repoRoot: Repository.current().root,
});
if (outcome.error !== undefined) {
  stdout.error(outcome.error, outcome.isUsage ? { icon: false } : undefined);
  process.exit(1);
}
outcome.warnings.forEach(({ cause, message }) => {
  stdout.warn(message, { cause });
});
stdout.write(outcome.output);

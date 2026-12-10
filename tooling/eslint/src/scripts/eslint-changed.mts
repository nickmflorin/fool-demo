#!/usr/bin/env node
/**
 * Lints the files the branch changed against the branch its pull request targets, or `origin/main`
 * where no pull request answers, plus anything uncommitted, within the directory it is run from,
 * and exits zero when nothing lintable changed.
 *
 * Arguments:
 * - `--cache`: caches each file's result by its content, so a repeat run lints only what changed.
 * - `--fix`: writes every fix to disk before reporting what remains.
 * - `--quiet`: runs only the rules set to `error` and reports only errors.
 * - `--format <name>`: writes the committed files' results with that ESLint formatter.
 * - `--output-file <path>`: writes the committed files' results to that file instead of printing.
 *
 * @example
 * yarn workspace api eslint:changed
 *
 * @example
 * yarn workspace api eslint:changed --format json --output-file eslint-report.json
 *
 * @example
 * yarn workspace api eslint:cached:changed
 *
 * @example
 * yarn workspace api eslint:format:changed
 *
 * @example
 * yarn workspace api eslint:errors:changed
 */
import { branchChangedFiles } from '@tooling/github/git';

import { parseLintArguments, runLint } from '../support/cli/lint.mts';

/**
 * Defines the file extensions ESLint owns: the code families plus the structured-data formats the
 * json and yml modules validate.
 *
 * Markdown and stylesheets belong to Prettier alone and have no lint surface.
 */
const LintableExtensions = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.jsonc',
  '.yml',
  '.yaml',
];

const flags = parseLintArguments(process.argv.slice(2));
const lintable = branchChangedFiles(process.cwd()).filter(path =>
  LintableExtensions.some(extension => path.endsWith(extension)),
);

if (lintable.length === 0) {
  process.stderr.write('eslint-changed: no lintable files changed\n');
} else {
  process.stderr.write(`eslint-changed: linting ${String(lintable.length)} changed file(s)\n`);
  process.exitCode = await runLint({ cwd: process.cwd(), patterns: lintable, ...flags });
}

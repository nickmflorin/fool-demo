#!/usr/bin/env node
/**
 * Lints every file under the directory it is run from, whatever git makes of it, and fails only on
 * an error in a file that is not a local file.
 *
 * A local file's findings print under a heading of their own and never decide the exit status, so a
 * full run on a developer's machine fails where CI would and nowhere else.
 *
 * Arguments:
 * - `--cache`: caches each file's result by its content, so a repeat run lints only what changed.
 * - `--fix`: writes every fix to disk before reporting what remains.
 * - `--quiet`: runs only the rules set to `error` and reports only errors.
 * - `--format <name>`: writes the committed files' results with that ESLint formatter.
 * - `--output-file <path>`: writes the committed files' results to that file instead of printing.
 *
 * @example
 * yarn workspace api eslint
 *
 * @example
 * yarn workspace api eslint --format json --output-file eslint-report.json
 *
 * @example
 * yarn workspace api eslint:cached
 *
 * @example
 * yarn workspace api eslint:format
 *
 * @example
 * yarn workspace api eslint:errors
 */
import { parseLintArguments, runLint } from '../support/cli/lint.mts';

process.exitCode = await runLint({
  cwd: process.cwd(),
  patterns: ['.'],
  ...parseLintArguments(process.argv.slice(2)),
});

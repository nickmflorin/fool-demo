#!/usr/bin/env node
/**
 * Checks the formatting of the files the branch changed against the branch its pull request
 * targets, or `origin/main` where no pull request answers, plus anything uncommitted, within the
 * directory it is run from.
 *
 * Arguments:
 * - `--cache`: caches each file's result by its content, so a repeat run reads only what changed.
 * - `--outside-workspaces`: leaves out every directory the root manifest declares as a workspace,
 *   so the root covers only the files no workspace's own run reaches.
 * - `--write`: rewrites every unformatted changed file in place instead of reporting it.
 *
 * @example
 * yarn workspace api prettier:changed
 *
 * @example
 * yarn prettier:root:changed
 *
 * @example
 * yarn workspace api prettier:format:changed
 */
import { join } from 'node:path';

import type { BranchChangedFilesOptions } from '@tooling/github/git';
import { branchChangedFiles } from '@tooling/github/git';
import { runScript } from '@tooling/lib/entry';

import type { SpawnPrettier } from '../run-prettier.mts';

import { isRegularFile, pathsOutsideWorkspaces, runPrettier } from '../run-prettier.mts';

/**
 * Defines where {@link prettierChanged} runs, and the ref the branch is measured from.
 */
export interface PrettierChangedOptions extends BranchChangedFilesOptions {
  /**
   * The directory whose changed files are checked or formatted.
   */
  readonly cwd: string;
  readonly spawn?: SpawnPrettier;
}

/**
 * Checks or formats the files a branch changed under a directory, as the command line asks.
 *
 * A symlink is left out of the set, because Prettier rejects one named on its command line, and so
 * is a path no longer on disk, which Prettier cannot read.
 *
 * @param {readonly string[]} args The arguments after the command's name.
 * @param {PrettierChangedOptions} options
 *   Where to run, the ref to measure from, and optionally how to start Prettier.
 *
 * @returns {number} The exit status {@link runPrettier} settles on, or 0 where nothing changed.
 */
export const prettierChanged = (
  args: readonly string[],
  { cwd, spawn, ...range }: PrettierChangedOptions,
): number => {
  const changed = branchChangedFiles(cwd, range).filter(file => isRegularFile(join(cwd, file)));
  const files = args.includes('--outside-workspaces')
    ? pathsOutsideWorkspaces(cwd, changed)
    : changed;
  if (files.length === 0) {
    process.stderr.write('prettier-changed: no files changed\n');
    return 0;
  }
  process.stderr.write(`prettier-changed: checking ${String(files.length)} changed file(s)\n`);
  return runPrettier({
    cache: args.includes('--cache'),
    cwd,
    spawn,
    targets: files,
    write: args.includes('--write'),
  });
};

/* istanbul ignore next -- true only when this module is the process entry point, which it never
   is under the test runner; the wiring inside is covered in process by the entry helper's spec. */
if (import.meta.main) {
  await runScript(prettierChanged);
}

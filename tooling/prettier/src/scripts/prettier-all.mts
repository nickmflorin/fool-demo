#!/usr/bin/env node
/**
 * Checks the formatting of every file git would carry under the directory it is run from, and of
 * every local file beneath it, and fails only on a file that is not a local file.
 *
 * A local file's findings print under a heading of their own and never decide the exit status, so a
 * full run on a developer's machine fails where CI would and nowhere else; a gitignored file that
 * is not a local file is never read, for the same reason.
 *
 * Arguments:
 * - `--cache`: caches each file's result by its content, so a repeat run reads only what changed.
 * - `--write`: rewrites every unformatted file in place instead of reporting it.
 * - `--outside-workspaces`: leaves out every directory the root manifest declares as a workspace,
 *   so the root covers only the files no workspace's own run reaches.
 *
 * @example
 * yarn prettier
 *
 * @example
 * yarn prettier:root
 *
 * @example
 * yarn workspace api prettier:format
 */
import { runScript } from '@tooling/lib/entry';

import type { SpawnPrettier } from '../run-prettier.mts';

import { filesToCheckUnder, runPrettier } from '../run-prettier.mts';

/**
 * Defines where {@link prettierAll} runs.
 */
export interface PrettierAllOptions {
  /**
   * The directory whose files are checked or formatted.
   */
  readonly cwd: string;
  readonly spawn?: SpawnPrettier;
}

/**
 * Checks or formats every file under a directory, as the command line asks.
 *
 * @param {readonly string[]} args The arguments after the command's name.
 * @param {PrettierAllOptions} options Where to run, and optionally how to start Prettier.
 *
 * @returns {number} The exit status {@link runPrettier} settles on.
 */
export const prettierAll = (args: readonly string[], { cwd, spawn }: PrettierAllOptions): number =>
  runPrettier({
    cache: args.includes('--cache'),
    cwd,
    spawn,
    targets: filesToCheckUnder(cwd, { outsideWorkspaces: args.includes('--outside-workspaces') }),
    write: args.includes('--write'),
  });

/* istanbul ignore next -- true only when this module is the process entry point, which it never
   is under the test runner; the wiring inside is covered in process by the entry helper's spec. */
if (import.meta.main) {
  await runScript(prettierAll);
}

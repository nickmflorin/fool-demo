#!/usr/bin/env node
/**
 * Formats the files it is given with the root Prettier, each from inside the checkout holding it,
 * and refuses a file outside every checkout of this repository rather than formatting it against a
 * configuration this repository does not own.
 *
 * The plain `prettier --write --ignore-path ./.prettierignore <files>` is correct only when run
 * from the files' own checkout. Run from the main checkout against a file under
 * `.claude/worktrees/`, the root ignore file matches the file and Prettier skips it while reporting
 * success, so a file that looks formatted locally fails the formatting check in CI.
 *
 * Arguments:
 * - `<file>…`: the files to format, relative to the current directory or absolute.
 *
 * @example
 * yarn exec prettier-write docs/wiki/practices/workflow/secrets.md src/main.ts
 */
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';

import { Checkout, checkoutRootOf } from '@tooling/github/checkouts';
import { RepoRoot } from '@tooling/lib/constants';
import { runScript } from '@tooling/lib/entry';

import type { PrettierWriteResult, SpawnPrettierWrite } from '../prettier-write.mts';

import { writeInCheckout } from '../prettier-write.mts';

const HomeRoot = realpathSync(RepoRoot);

/**
 * Defines a command line's files, partitioned by the checkout of this repository that holds each.
 */
export interface CheckoutGroups {
  readonly groups: ReadonlyMap<string, readonly string[]>;
  readonly refused: readonly string[];
}

/**
 * Defines how {@link groupByCheckout} resolves the paths it is given.
 */
export interface GroupByCheckoutOptions {
  /**
   * The directory a relative path resolves against.
   */
  readonly cwd: string;
}

/**
 * Defines where {@link formatFiles} resolves relative paths from, and how it starts Prettier.
 */
export interface FormatFilesOptions {
  /**
   * The directory a relative path resolves against.
   */
  readonly cwd: string;
  readonly spawn?: SpawnPrettierWrite;
}

/**
 * Sorts files into the checkouts of this repository that hold them, in first-seen order.
 *
 * @param {readonly string[]} files The paths to sort, relative to `cwd` or absolute.
 * @param {GroupByCheckoutOptions} options Where a relative path resolves from.
 *
 * @returns {CheckoutGroups} The absolute paths by checkout root, and the paths refused.
 */
export const groupByCheckout = (
  files: readonly string[],
  { cwd }: GroupByCheckoutOptions,
): CheckoutGroups => {
  const groups = new Map<string, string[]>();
  const refused: string[] = [];
  for (const file of files) {
    const absolute = resolve(cwd, file);
    const root = checkoutRootOf(absolute);
    if (root === null || !Checkout.at(root).isSameRepositoryAs(HomeRoot)) {
      refused.push(file);
      continue;
    }
    groups.set(root, [...(groups.get(root) ?? []), absolute]);
  }
  return { groups, refused };
};

const reportWrite = (root: string, result: PrettierWriteResult): boolean => {
  switch (result.status) {
    case 'failed':
      process.stderr.write(`prettier-write: ${root}: ${result.stderr}\n`);
      return true;
    case 'no-binary':
      process.stderr.write(`prettier-write: ${root}: no Prettier binary in either checkout\n`);
      return true;
    case 'written':
      for (const line of result.rewrote) {
        process.stdout.write(`${root}: ${line}\n`);
      }
      return false;
  }
};

/**
 * Formats every group and reports what happened, returning the exit status.
 *
 * @param {readonly string[]} files The paths named on the command line.
 * @param {FormatFilesOptions} options
 *   Where a relative path resolves from, and optionally how to start Prettier.
 *
 * @returns {Promise<number>} Zero when every file was formatted or left unchanged, otherwise two.
 */
export const formatFiles = async (
  files: readonly string[],
  { cwd, spawn }: FormatFilesOptions,
): Promise<number> => {
  if (files.length === 0) {
    process.stderr.write('Usage: prettier-write <files...>\n');
    return 2;
  }
  const { groups, refused } = groupByCheckout(files, { cwd });
  for (const file of refused) {
    process.stderr.write(`prettier-write: ${file} is not inside a checkout of this repository\n`);
  }
  const results = await Promise.all(
    [...groups].map(async ([root, grouped]) => ({
      result: await writeInCheckout({ fallbackRoot: HomeRoot, files: grouped, root, spawn }),
      root,
    })),
  );
  const failed = results.map(({ result, root }) => reportWrite(root, result));
  return failed.includes(true) || refused.length > 0 ? 2 : 0;
};

/* istanbul ignore next -- true only when this module is the process entry point, which it never
   is under the test runner; the wiring inside is covered in process by the entry helper's spec. */
if (import.meta.main) {
  await runScript(formatFiles);
}

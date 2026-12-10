import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { copyTree } from './copy.mts';

/**
 * Defines the name of the file, under the worktree's own git directory, recording what each copied
 * local entry held when this script last wrote it.
 *
 * The record is what tells a copy that drifted from the primary's because the primary moved apart
 * from one that was edited in the worktree. Without it the sync would replace or remove the
 * worktree's copy either way, and a worktree's copy of a local rule is the only copy of that edit.
 */
const SeedRecordName = 'local-corpus-seed.json';

const SeedBaseName = 'local-corpus-seed';

type SeedRecord = Partial<Record<string, string>>;

/**
 * Resolves a checkout's git directory from its `.git` entry alone: the directory itself in a
 * primary checkout, or the directory the `gitdir:` line of a linked worktree's `.git` file names.
 *
 * The entry is read rather than asked of git because the seeding runs where git is told not to be
 * consulted, and a checkout that is no repository at all simply keeps no record.
 *
 * @returns {null | string} The git directory, or null where the checkout has no `.git` entry.
 */
const gitDirectoryOf = (worktreeRoot: string): null | string => {
  const entry = join(worktreeRoot, '.git');
  const stats = lstatSync(entry, { throwIfNoEntry: false });
  if (stats?.isDirectory() === true) {
    return entry;
  }
  if (stats?.isFile() === true) {
    return resolve(
      worktreeRoot,
      readFileSync(entry, 'utf8')
        .replace(/^gitdir:\s*/, '')
        .trim(),
    );
  }
  return null;
};

const readSeedRecord = (path: string): SeedRecord => {
  if (!existsSync(path)) {
    return {};
  }
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return typeof parsed === 'object' && parsed !== null
    ? Object.fromEntries(
        Object.entries(parsed).filter(
          (pair): pair is [string, string] => typeof pair[1] === 'string',
        ),
      )
    : {};
};

/**
 * Reduces an entry's contents to one comparable string: a link by its target, a file by its bytes,
 * and a directory by its children's names and contents.
 */
export const contentsOf = (path: string): string => {
  const stats = lstatSync(path);
  if (stats.isSymbolicLink()) {
    return JSON.stringify({ link: readlinkSync(path) });
  }
  if (stats.isDirectory()) {
    const children = readdirSync(path)
      .sort()
      .map(name => [name, contentsOf(join(path, name))]);
    return JSON.stringify({ children });
  }
  return JSON.stringify({ file: readFileSync(path, 'base64') });
};

const digestOf = (path: string): string =>
  createHash('sha256').update(contentsOf(path)).digest('hex');

/**
 * Defines the record of a worktree's seeded copies while a seed or a sync runs over it.
 */
export interface SeedLedger {
  /**
   * The location the seeded copies and the record are kept in, or null in a checkout that is no
   * repository, which keeps neither.
   */
  readonly location: null | { readonly basePath: string; readonly path: string };
  readonly record: SeedRecord;
}

export const openSeedLedger = (worktreeRoot: string): SeedLedger => {
  const gitDirectory = gitDirectoryOf(worktreeRoot);
  if (gitDirectory === null) {
    return { location: null, record: {} };
  }
  const path = join(gitDirectory, SeedRecordName);
  return {
    location: { basePath: join(gitDirectory, SeedBaseName), path },
    record: readSeedRecord(path),
  };
};

export const closeSeedLedger = ({ location, record }: SeedLedger): void => {
  if (location !== null) {
    writeFileSync(location.path, `${JSON.stringify(record, null, 2)}\n`);
  }
};

/**
 * Answers whether an entry holds what this script last wrote to a worktree's copy: the copy itself,
 * to tell whether replacing or removing it loses nothing, or the primary's file, to tell whether
 * the primary moved on since.
 *
 * A path with no record was written by something else.
 */
export const isAsSeeded = ({ record }: SeedLedger, relative: string, target: string): boolean =>
  record[relative] === digestOf(target);

/**
 * Records what a worktree's copy holds as what this script wrote there, keeping a copy of it as the
 * base a later merge reads.
 */
export const recordSeeded = (ledger: SeedLedger, relative: string, target: string): void => {
  const digest = digestOf(target);
  const base = ledger.location === null ? null : join(ledger.location.basePath, relative);
  if (
    base !== null &&
    (ledger.record[relative] !== digest || lstatSync(base, { throwIfNoEntry: false }) === undefined)
  ) {
    rmSync(base, { force: true, recursive: true });
    mkdirSync(dirname(base), { recursive: true });
    copyTree(target, base);
  }
  ledger.record[relative] = digest;
};

/**
 * Drops an entry's record and deletes the copy kept as its base.
 */
export const forgetSeeded = (ledger: SeedLedger, relative: string): void => {
  if (ledger.location !== null) {
    rmSync(join(ledger.location.basePath, relative), { force: true, recursive: true });
  }
  delete ledger.record[relative];
};

/**
 * Locates the copy kept of what this script last wrote to an entry, which a worktree seeded before
 * the copies were kept does not have.
 *
 * @returns {null | string} The kept copy, or null where none is kept.
 */
export const seededBaseOf = ({ location, record }: SeedLedger, relative: string): null | string => {
  if (location === null || record[relative] === undefined) {
    return null;
  }
  const base = join(location.basePath, relative);
  return lstatSync(base, { throwIfNoEntry: false }) === undefined ? null : base;
};

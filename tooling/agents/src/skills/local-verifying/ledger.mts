import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';
import { entriesAt } from '@tooling/github/git';
import { UnreadableFileError } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';
import type { TypeMovingFixRule } from '@tooling/monorepo/config/local-verifying';
import {
  FamilyInputs,
  HeadKeyedFamilies,
  LocalVerifyingCache,
  LocalVerifyingFileFamily,
  TypeMovingFixRules,
  WorkspaceLintInputs,
} from '@tooling/monorepo/config/local-verifying';

/**
 * Defines what a recorded file result carries: the key it was computed under and the verdict.
 */
export const FileRecordSchema = z.object({
  at: z.string(),
  base: z.string(),
  blob: z.string(),
  blockingRules: z.array(z.string()),
  closure: z.string(),
  config: z.string(),
  family: z.nativeEnum(LocalVerifyingFileFamily),
  path: z.string(),
  status: z.enum(['fail', 'pass']),
  typeAwareMessages: z.number().int().nonnegative(),
  typeAwareRules: z.array(z.string()),
});

export type FileRecord = z.infer<typeof FileRecordSchema>;

/**
 * Describes the inputs a file's result was computed from, which a later check compares against.
 */
export interface FileKey {
  /**
   * The fork point the result was measured from, which decides whether a lint warning predates the
   * branch; empty for a family the fork point does not reach.
   */
  readonly base: string;
  readonly blob: string;
  /**
   * The digest of the changed files and unresolved imports the file's import closure reaches; empty
   * for a family that reads no other file.
   */
  readonly closure: string;
  /**
   * The digest of the family's configuration inputs.
   */
  readonly config: string;
}

/**
 * Defines where a file stands for one family: current and passing, current and failing, recorded
 * under a key that no longer holds, or never recorded.
 */
export type FileState = 'fail' | 'never' | 'pass' | 'stale';

/**
 * Digests a list of strings to sixteen hex characters.
 *
 * @param {readonly string[]} parts The strings, in the order they are digested.
 */
export const digest = (parts: readonly string[]): string =>
  createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 16);

/**
 * Lists the configuration inputs a family's result depends on for a file linted from a workspace.
 *
 * @param {LocalVerifyingFileFamily} family The family whose inputs are listed.
 * @param {string} workspace The directory whose configuration lints the file, `.` for the root.
 *
 * @returns {string[]} The repository-relative input paths, sorted.
 */
export const configInputsOf = (family: LocalVerifyingFileFamily, workspace: string): string[] =>
  [
    ...FamilyInputs[family],
    ...((family === 'lint' || family === 'lint-program-free') && workspace !== '.'
      ? WorkspaceLintInputs.map(input => `${workspace}/${input}`)
      : []),
  ].sort();

/**
 * Digests a family's configuration inputs at a tree.
 *
 * @param {string} root The checkout root.
 * @param {string} tree The tree the inputs are read from.
 * @param {readonly string[]} inputs The inputs, as {@link configInputsOf} lists them.
 */
export const configDigestAt = (root: string, tree: string, inputs: readonly string[]): string =>
  digest([...entriesAt(root, tree, inputs)].map(([path, entry]) => `${path}:${entry}`));

/**
 * Resolves where one file's result for one family is kept.
 *
 * @param {string} root The checkout root.
 * @param {LocalVerifyingFileFamily} family The family the result belongs to.
 * @param {string} path The repository-relative file path.
 *
 * @returns {string} The record's absolute path.
 */
export const fileRecordPath = (
  root: string,
  family: LocalVerifyingFileFamily,
  path: string,
): string => join(root, LocalVerifyingCache.files, family, `${digest([path])}.json`);

/**
 * Reads one file's recorded result for one family, or null where none is kept or it does not parse.
 *
 * @param {string} root The checkout root.
 * @param {LocalVerifyingFileFamily} family The family the result was recorded under.
 * @param {string} path The repository-relative file path.
 *
 * @returns {FileRecord | null} The record, or null.
 */
export const readFileRecord = (
  root: string,
  family: LocalVerifyingFileFamily,
  path: string,
): FileRecord | null => {
  const location = fileRecordPath(root, family, path);
  const record = readJsonFile(location, { schema: FileRecordSchema });
  if (record.error instanceof UnreadableFileError) {
    stdout.warn(
      `The local-verifying ledger at ${location} is unreadable, so the file reads as never ` +
        `checked: ${String(record.error.cause)}`,
    );
  }
  return record.data ?? null;
};

/**
 * Discards every recorded result of one family, so each file is checked again.
 *
 * @param {string} root The checkout root.
 * @param {LocalVerifyingFileFamily} family The family whose results are discarded.
 */
export const clearFamily = (root: string, family: LocalVerifyingFileFamily): void => {
  rmSync(join(root, LocalVerifyingCache.files, family), { force: true, recursive: true });
};

export const writeFileRecord = (root: string, record: FileRecord): void => {
  const location = fileRecordPath(root, record.family, record.path);
  mkdirSync(join(location, '..'), { recursive: true });
  writeFileSync(location, `${JSON.stringify(record, null, 2)}\n`);
};

/**
 * Answers whether a record was computed under the same inputs a key describes.
 *
 * @param {FileRecord} record The recorded result.
 * @param {FileKey} key The inputs as they stand now.
 *
 * @returns {boolean} Whether every input matches.
 */
export const isCurrent = (record: FileRecord, key: FileKey): boolean =>
  record.base === key.base &&
  record.blob === key.blob &&
  record.closure === key.closure &&
  record.config === key.config;

/**
 * Resolves where one file stands for one family against the inputs as they stand now.
 *
 * @param {FileRecord | null} record The recorded result, or null where there is none.
 * @param {FileKey} key The inputs as they stand now.
 */
export const fileStateOf = (record: FileRecord | null, key: FileKey): FileState => {
  if (record === null) {
    return 'never';
  }
  return isCurrent(record, key) ? record.status : 'stale';
};

/**
 * Folds the states of every file a check covers into the check's own state: a current failure
 * anywhere fails it, every file current and passing passes it, and otherwise it is stale where any
 * file was ever recorded and never run where none was.
 *
 * @param {readonly FileState[]} states Each covered file's state.
 *
 * @returns {FileState} The check's state.
 */
export const foldFileStates = (states: readonly FileState[]): FileState => {
  if (states.includes('fail')) {
    return 'fail';
  }
  if (states.every(state => state === 'pass')) {
    return 'pass';
  }
  return states.some(state => state !== 'never') ? 'stale' : 'never';
};

/**
 * Defines how many fixer rewrites {@link canonicalBlob} follows back before it stops, which bounds
 * a chain a corrupted ledger could otherwise make circular.
 */
const MaxFixerChain = 32;

const equivalencePath = (root: string, blob: string): string =>
  join(root, LocalVerifyingCache.fixed, blob);

/**
 * Answers whether a fix that resolved these rules may have changed a declaration's type.
 *
 * @param {Iterable<string>} rules The rules the fix resolved.
 *
 * @returns {boolean} Whether any of them is in {@link TypeMovingFixRules}.
 */
export const fixMovesTypes = (rules: Iterable<string>): boolean =>
  [...rules].some(rule => TypeMovingFixRules.includes(rule as TypeMovingFixRule));

/**
 * Records that a fixer rewrote one blob into another, so everything that reads the file through its
 * types can treat the two as the same file.
 *
 * A Prettier fix, and an ESLint fix outside {@link TypeMovingFixRules}, rewrites layout, order and
 * spelling of syntax without changing a type, so an importer's type-aware result and a workspace's
 * typecheck read the rewritten file exactly as they read the original.
 *
 * @param {string} root The checkout root.
 * @param {string} from The blob the fixer read.
 * @param {string} to The blob the fixer wrote.
 */
export const recordFixerRewrite = (root: string, from: string, to: string): void => {
  if (from === to) {
    return;
  }
  const location = equivalencePath(root, to);
  mkdirSync(join(location, '..'), { recursive: true });
  writeFileSync(location, from);
};

/**
 * Resolves a blob to the one it descends from through recorded fixer rewrites, or to itself where
 * no fixer produced it.
 *
 * @param {string} root The checkout root.
 * @param {string} blob The blob to follow back through recorded rewrites.
 *
 * @returns {string} The earliest blob the chain reaches.
 */
export const canonicalBlob = (root: string, blob: string): string => {
  let current = blob;
  for (let step = 0; step < MaxFixerChain; step++) {
    const location = equivalencePath(root, current);
    if (!existsSync(location)) {
      return current;
    }
    current = readFileSync(location, 'utf8').trim();
  }
  return current;
};

/**
 * Answers whether the Stop pass may leave a file to a passing result: the file passed the family
 * with the same content under the same configuration.
 *
 * The import closure and the fork point are not compared. The Stop pass runs only the rules that
 * need no type program, so what a type-aware rule reads from other files cannot change its answer,
 * and it holds a warning on a line changed against `HEAD`, which a line local-verifying measured
 * against the fork point already covers.
 *
 * @param {FileRecord | null} record The recorded result, or null where there is none.
 * @param {Pick<FileKey, 'blob' | 'config'>} key The file's content and configuration now.
 *
 * @returns {boolean} Whether the Stop pass may skip the file for the family.
 */
export const isTrustedAtStop = (
  record: FileRecord | null,
  key: Pick<FileKey, 'blob' | 'config'>,
): boolean =>
  record !== null &&
  record.status === 'pass' &&
  record.blob === key.blob &&
  record.config === key.config;

/**
 * Answers whether a check may leave a file to a pass a schedule trigger recorded: the file passed
 * the family with the same content under the same configuration, and, for a family in
 * {@link HeadKeyedFamilies}, against the same version at `HEAD`.
 *
 * @param {FileRecord | null} record The recorded result, or null where there is none.
 * @param {Pick<FileKey, 'base' | 'blob' | 'config'>} key
 *   The file's content and configuration now, and its blob at `HEAD` as the base.
 *
 * @returns {boolean} Whether the check may skip the file.
 */
export const isTrustedPass = (
  record: FileRecord | null,
  key: Pick<FileKey, 'base' | 'blob' | 'config'>,
): boolean => {
  if (record === null || !isTrustedAtStop(record, key)) {
    return false;
  }
  return !HeadKeyedFamilies.some(family => family === record.family) || record.base === key.base;
};

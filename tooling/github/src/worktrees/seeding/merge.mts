import { lstatSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { WorktreeRoots } from './context.mts';
import type { SeedLedger } from './seed-ledger.mts';

import { CommandError, git } from '../../git/runner.mts';

import { LocalSettingsPath } from './classify.mts';
import { isAsSeeded, seededBaseOf } from './seed-ledger.mts';

/**
 * Defines the highest exit status `git merge-file` uses to count conflicts.
 *
 * A status above it reports an error.
 */
const MaxConflictStatus = 127;

const MergeLabels = ['-L', 'worktree', '-L', 'seed', '-L', 'primary'];

/**
 * Defines a three-way merge of a worktree's copy of a local entry with the primary's file.
 */
export interface LocalMerge {
  /**
   * The number of conflicting hunks, each marked in the text, or 0 where the merge is clean.
   */
  readonly conflicts: number;
  /**
   * The kind of merge that produced the text: a merge of JSON values, or a line-based text merge.
   */
  readonly method: 'json' | 'text';
  readonly text: string;
}

/**
 * Defines what an attempt to merge a worktree's copy of a local entry with the primary's file
 * produced: the merge, or the reason none could be made.
 */
export type MergeAttempt =
  | { readonly kind: 'merged'; readonly merge: LocalMerge }
  | { readonly kind: 'no-base'; readonly merge?: never }
  | { readonly kind: 'not-a-file'; readonly merge?: never };

interface LocalMergeArgs {
  readonly ledger: SeedLedger;
  readonly relative: string;
  readonly roots: WorktreeRoots;
}

interface MergePaths {
  readonly base: string;
  readonly copy: string;
  readonly original: string;
}

type JsonRecord = Partial<Record<string, unknown>>;

type JsonMerge =
  | { readonly kind: 'conflict'; readonly value?: never }
  | { readonly kind: 'merged'; readonly value: unknown };

interface JsonSides {
  readonly base: unknown;
  readonly copy: unknown;
  readonly primary: unknown;
}

interface RecordSides {
  readonly base: JsonRecord;
  readonly copy: JsonRecord;
  readonly primary: JsonRecord;
}

interface ArraySides {
  readonly base: readonly unknown[];
  readonly copy: readonly unknown[];
  readonly primary: readonly unknown[];
}

const isPlainFile = (path: string): boolean =>
  lstatSync(path, { throwIfNoEntry: false })?.isFile() === true;

const isJsonRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isJsonArray = (value: unknown): value is readonly unknown[] => Array.isArray(value);

const canonicalOf = (value: unknown): string => {
  if (isJsonArray(value)) {
    return `[${value.map(canonicalOf).join(',')}]`;
  }
  if (isJsonRecord(value)) {
    const entries = Object.keys(value)
      .sort()
      .map(key => `${JSON.stringify(key)}:${canonicalOf(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
};

const isSameJson = (first: unknown, second: unknown): boolean =>
  first === undefined || second === undefined
    ? first === second
    : canonicalOf(first) === canonicalOf(second);

const mergeArrays = ({ base, copy, primary }: ArraySides): unknown[] => {
  const baseKeys = new Set(base.map(canonicalOf));
  const copyKeys = new Set(copy.map(canonicalOf));
  const primaryKeys = new Set(primary.map(canonicalOf));
  return [
    ...primary.filter(
      element => copyKeys.has(canonicalOf(element)) || !baseKeys.has(canonicalOf(element)),
    ),
    ...copy.filter(
      element => !primaryKeys.has(canonicalOf(element)) && !baseKeys.has(canonicalOf(element)),
    ),
  ];
};

const mergeJson = ({ base, copy, primary }: JsonSides): JsonMerge => {
  if (isSameJson(primary, copy)) {
    return { kind: 'merged', value: primary };
  }
  if (isJsonRecord(primary) && isJsonRecord(copy)) {
    return mergeRecords({ base: isJsonRecord(base) ? base : {}, copy, primary });
  }
  if (isJsonArray(primary) && isJsonArray(copy)) {
    const value = mergeArrays({ base: isJsonArray(base) ? base : [], copy, primary });
    return { kind: 'merged', value };
  }
  if (isSameJson(base, primary)) {
    return { kind: 'merged', value: copy };
  }
  if (isSameJson(base, copy)) {
    return { kind: 'merged', value: primary };
  }
  return { kind: 'conflict' };
};

const mergeRecords = ({ base, copy, primary }: RecordSides): JsonMerge => {
  const keys = new Set([...Object.keys(primary), ...Object.keys(copy)]);
  const entries: [string, unknown][] = [];
  for (const key of keys) {
    const merge = mergeJson({ base: base[key], copy: copy[key], primary: primary[key] });
    if (merge.kind === 'conflict') {
      return merge;
    }
    if (merge.value !== undefined) {
      entries.push([key, merge.value]);
    }
  }
  return { kind: 'merged', value: Object.fromEntries(entries) };
};

const parseJsonRecord = (path: string): JsonRecord | null => {
  const text = readFileSync(path, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    /* istanbul ignore next -- `JSON.parse` throws only a `SyntaxError` on a string, so this
       rethrow is unreachable by construction. Remove this if the parse ever takes a reviver. */
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    return null;
  }
  return isJsonRecord(parsed) ? parsed : null;
};

const mergeSettings = ({ base, copy, original }: MergePaths): LocalMerge | null => {
  const baseRecord = parseJsonRecord(base);
  const copyRecord = parseJsonRecord(copy);
  const primaryRecord = parseJsonRecord(original);
  if (baseRecord === null || copyRecord === null || primaryRecord === null) {
    return null;
  }
  const merge = mergeRecords({ base: baseRecord, copy: copyRecord, primary: primaryRecord });
  return merge.kind === 'merged'
    ? { conflicts: 0, method: 'json', text: `${JSON.stringify(merge.value, null, 2)}\n` }
    : null;
};

const mergeText = ({ base, copy, original }: MergePaths): LocalMerge => {
  const mergeArgs = ['merge-file', '-p', '--diff3', ...MergeLabels, copy, base, original];
  try {
    return { conflicts: 0, method: 'text', text: git(mergeArgs, { cwd: dirname(copy) }) };
  } catch (error) {
    /* istanbul ignore next -- a `git merge-file` that errors rather than counting conflicts,
       which a spec cannot provoke without breaking git itself. Remove this when the git runner is
       injected. */
    if (
      !(error instanceof CommandError) ||
      error.status === null ||
      error.status < 1 ||
      error.status > MaxConflictStatus
    ) {
      throw error;
    }
    return { conflicts: error.status, method: 'text', text: error.stdout };
  }
};

/**
 * Locates the base of a merge: the copy the ledger kept of what was seeded, or the primary's file
 * itself where it is still as seeded, which a worktree seeded before the ledger kept copies needs.
 */
export const mergeBaseOf = ({ ledger, relative, roots }: LocalMergeArgs): null | string => {
  const original = join(roots.mainRoot, relative);
  return (
    seededBaseOf(ledger, relative) ??
    (isPlainFile(original) && isAsSeeded(ledger, relative, original) ? original : null)
  );
};

/**
 * Merges a worktree's copy of a local entry with the primary's file over what was seeded, marking
 * each conflicting hunk with all three versions.
 *
 * @returns {MergeAttempt}
 *   The merge, or why none was made: there is no base to merge over, or one of the three is not a
 *   plain file.
 */
export const mergeLocalCopy = (args: LocalMergeArgs): MergeAttempt => {
  const base = mergeBaseOf(args);
  if (base === null) {
    return { kind: 'no-base' };
  }
  const paths: MergePaths = {
    base,
    copy: join(args.roots.worktreeRoot, args.relative),
    original: join(args.roots.mainRoot, args.relative),
  };
  if (![paths.copy, paths.base, paths.original].every(isPlainFile)) {
    return { kind: 'not-a-file' };
  }
  const settingsMerge = args.relative === LocalSettingsPath ? mergeSettings(paths) : null;
  return { kind: 'merged', merge: settingsMerge ?? mergeText(paths) };
};

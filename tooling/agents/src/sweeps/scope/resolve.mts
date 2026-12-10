import { closeSync, existsSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { branchChangedFiles, trackedRegularFiles } from '@tooling/github/git';
import { Repository } from '@tooling/monorepo/model';

import type { ResolvedScope, ScopeArea, ScopeOptions, ScopeSource } from './types.mts';

import {
  FixedExclusions,
  HeadByteCount,
  headExclusionOf,
  isOfKind,
  isUnderPrefix,
  pathExclusionOf,
} from './exclusions.mts';

const AreaNamePrefix = 'area-';

const readHead = (root: string, path: string): null | string => {
  let descriptor: number;
  try {
    descriptor = openSync(join(root, path), 'r');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return '';
    }
    stdout.warn(`The head of ${path} could not be read, so the file is left out of the scope`, {
      cause: error,
    });
    return null;
  }
  try {
    const buffer = Buffer.alloc(HeadByteCount);
    const read = readSync(descriptor, buffer, 0, HeadByteCount, 0);
    return buffer.subarray(0, read).toString('utf8');
  } finally {
    closeSync(descriptor);
  }
};

/**
 * Builds the scope source that reads git and the filesystem under the given checkout root, listing
 * only regular files that exist on disk.
 */
export const scopeSourceAt = (root: string): ScopeSource => {
  const repository = Repository.at(root);
  return {
    changedFiles: base =>
      branchChangedFiles(root, { base }).filter(path => existsSync(join(root, path))),
    headOf: path => readHead(root, path),
    trackedFiles: () => trackedRegularFiles(root).filter(path => existsSync(join(root, path))),
    workspacePath: name => repository.findWorkspace({ name })?.path ?? null,
  };
};

const prefixOf = (entry: string, source: ScopeSource): string =>
  source.workspacePath(entry) ?? entry;

const selectedFrom = (options: ScopeOptions): readonly string[] => {
  const { all = false, branch, scope = [], source } = options;
  if (all && (scope.length > 0 || branch !== undefined)) {
    throw new Error('--all cannot be combined with --scope or --branch');
  }
  if (!all && scope.length === 0 && branch === undefined) {
    throw new Error('pass --scope, --branch or --all');
  }
  const tracked = source.trackedFiles();
  if (all) {
    return tracked;
  }
  const fromScope = scope.flatMap(entry => {
    const prefix = prefixOf(entry, source);
    const matched = tracked.filter(path => isUnderPrefix(path, prefix));
    if (matched.length === 0) {
      throw new Error(`--scope entry "${entry}" matches no tracked file or workspace`);
    }
    return matched;
  });
  const fromBranch = branch === undefined ? [] : source.changedFiles(branch);
  return [...fromScope, ...fromBranch];
};

const splitInto = (
  files: readonly string[],
  count: number,
  unitOf: (path: string) => string,
): ScopeArea[] => {
  if (!Number.isInteger(count) || count < 1) {
    throw new Error('--split takes a whole number of at least 1');
  }
  const units = [...Map.groupBy(files, unitOf).values()];
  const areaCount = Math.min(count, Math.max(units.length, 1));
  const baseSize = Math.floor(units.length / areaCount);
  const remainder = units.length % areaCount;
  const areas: ScopeArea[] = [];
  let start = 0;
  for (let index = 0; index < areaCount; index++) {
    const end = start + baseSize + (index < remainder ? 1 : 0);
    areas.push({ files: units.slice(start, end).flat(), name: `${AreaNamePrefix}${index + 1}` });
    start = end;
  }
  return areas;
};

/**
 * Resolves the options to the sorted, de-duplicated files of the sweep kind that no exclusion
 * covers, split into areas that never divide the files of one unit. A file whose head cannot be
 * read is excluded.
 */
export const resolveScope = (options: ScopeOptions): ResolvedScope => {
  const { exclude = [], kind, source, split = 1, unitOf = path => path } = options;
  const prefixes = [...FixedExclusions, ...exclude.map(entry => prefixOf(entry, source))];
  const files = [...new Set(selectedFrom(options))]
    .filter(path => isOfKind(path, kind))
    .filter(path => pathExclusionOf(path, prefixes) === null)
    .filter(path => {
      const head = source.headOf(path);
      return head !== null && headExclusionOf(head) === null;
    })
    .sort();
  return { areas: splitInto(files, split, unitOf) };
};

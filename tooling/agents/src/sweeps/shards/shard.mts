import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { DefaultSweepShardSize } from '@tooling/monorepo/config/sweeps';

import type { Shard, ShardItem, ShardOptions, ShardRole } from './types.mts';

const SpecFolderNames: ReadonlySet<string> = new Set([
  'test',
  'tests',
  'spec',
  'specs',
  '__tests__',
]);
const SpecFilePattern = /\.(?:test|spec)\.[^/]+$/;

/**
 * Resolves whether the path is a spec file or a source file.
 *
 * Spec files are cheap to rewrite, so they go in their own shards.
 */
export const roleOf = (path: string): ShardRole =>
  SpecFilePattern.test(path) ||
  path
    .split('/')
    .slice(0, -1)
    .some(segment => SpecFolderNames.has(segment))
    ? 'spec'
    : 'source';

const groupByFile = (items: readonly ShardItem[]): Map<string, ShardItem[]> => {
  const groups = new Map<string, ShardItem[]>();
  for (const item of items) {
    const group = groups.get(item.path);
    if (group === undefined) {
      groups.set(item.path, [item]);
    } else {
      group.push(item);
    }
  }
  return groups;
};

const cutGroups = (groups: readonly (readonly ShardItem[])[], size: number): ShardItem[][] => {
  const cuts: ShardItem[][] = [];
  let current: ShardItem[] = [];
  for (const group of groups) {
    if (current.length > 0 && current.length + group.length > size) {
      cuts.push(current);
      current = [];
    }
    current.push(...group);
  }
  if (current.length > 0) {
    cuts.push(current);
  }
  return cuts;
};

/**
 * Cuts the items into shards of one role each, never splitting a file's items across shards.
 */
export const shardItems = (
  items: readonly ShardItem[],
  { size = DefaultSweepShardSize }: ShardOptions = {},
): Shard[] => {
  if (!Number.isInteger(size) || size < 1) {
    throw new Error('the shard size must be a whole number of at least 1');
  }
  const groups = [...groupByFile(items).values()];
  const shards: Shard[] = [];
  for (const role of ['source', 'spec'] as const) {
    const ofRole = groups.filter(group => roleOf(group[0].path) === role);
    for (const cut of cutGroups(ofRole, size)) {
      shards.push({
        files: [...new Set(cut.map(item => item.path))],
        index: shards.length + 1,
        items: cut,
        role,
      });
    }
  }
  return shards;
};

/**
 * Writes the shard's items and file list into the directory, creating it as needed.
 */
export const writeShard = (dir: string, shard: Shard): void => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'items.jsonl'),
    shard.items.map(item => `${JSON.stringify(item)}\n`).join(''),
  );
  writeFileSync(join(dir, 'files.txt'), shard.files.map(file => `${file}\n`).join(''));
};

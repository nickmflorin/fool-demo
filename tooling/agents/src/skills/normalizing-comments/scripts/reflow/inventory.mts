import { readFileSync } from 'node:fs';

import { trackedFiles } from '@tooling/github/git';

import { isInScope } from '../../../../sweeps/comments/index.mts';

export interface InventoryRow {
  readonly area: string;
  readonly kind: string;
  readonly path: string;
}

interface InventorySource {
  readonly file: string | undefined;
  readonly root: string;
}

interface SampleInput {
  readonly count: number;
  readonly excludeAreas: readonly string[];
  readonly rows: readonly InventoryRow[];
  readonly seed: number;
}

interface AreaInput {
  readonly area: string;
  readonly row: InventoryRow;
}

const RootArea = '.';
const TrackedKind = 'file';
const UnknownKind = '?';
const SeedIncrement = 0x6d2b79f5;
const SeedDivisor = 4294967296;

const rowFromListed = (line: string): InventoryRow => {
  const [kind, area = '', path = ''] = line.split('\t');
  return { area, kind, path };
};

const rowFromTracked = (path: string): InventoryRow => ({
  area: path.includes('/') ? path.slice(0, path.indexOf('/')) : RootArea,
  kind: TrackedKind,
  path,
});

/**
 * Builds the inventory rows of the files the reflow's scope admits, each filed under its top-level
 * directory as its area.
 */
export const rowsFromFiles = (files: readonly string[]): InventoryRow[] =>
  files.filter(isInScope).map(rowFromTracked);

export const inventoryOf = ({ file, root }: InventorySource): InventoryRow[] =>
  file === undefined
    ? rowsFromFiles(trackedFiles(root))
    : readFileSync(file, 'utf8').split('\n').filter(Boolean).map(rowFromListed);

export const rowsFromList = (file: string): InventoryRow[] =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map(path => ({ area: UnknownKind, kind: UnknownKind, path }));

export const isInArea = ({ area, row }: AreaInput): boolean =>
  row.area === area || row.path.startsWith(`${area}/`);

const randomSource = (initialSeed: number): (() => number) => {
  let seed = initialSeed;
  return () => {
    seed |= 0;
    seed = (seed + SeedIncrement) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / SeedDivisor;
  };
};

export const sampleRows = ({ count, excludeAreas, rows, seed }: SampleInput): InventoryRow[] => {
  const pool = rows.filter(row => !excludeAreas.some(area => isInArea({ area, row })));
  const random = randomSource(seed);
  for (let index = pool.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [pool[index], pool[swapIndex]] = [pool[swapIndex], pool[index]];
  }
  return pool.slice(0, count).sort((left, right) => left.path.localeCompare(right.path));
};

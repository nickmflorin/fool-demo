import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Output } from '@larder/node-lib/cli';
import { money, quantity } from '@larder/units';
import type { PantryItem } from '@larder/pantry';
import { Pantry, pantryItem } from '@larder/pantry';

import { savePantry } from '../src/store.mts';

export interface Recorder {
  readonly errors: string[];
  readonly logged: string[];
  readonly output: Output;
}

const TempDirs: string[] = [];

export const FlourItem: PantryItem = pantryItem({
  caseSize: 4,
  id: 'flour',
  name: 'Flour',
  stock: quantity(2, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
});

export const RiceItem: PantryItem = pantryItem({
  caseSize: 6,
  expiresOn: '2027-01-31',
  id: 'rice',
  name: 'Rice',
  stock: quantity(500, 'g'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
});

export const makeTempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'larder-'));
  TempDirs.push(dir);
  return dir;
};

export const removeTempDirs = (): void => {
  for (const dir of TempDirs.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
};

export const seedPantryFile = (path: string): void => {
  savePantry(path, new Pantry([FlourItem, RiceItem]));
};

export const recorderOf = (): Recorder => {
  const errors: string[] = [];
  const logged: string[] = [];
  return {
    errors,
    logged,
    output: {
      error: message => {
        errors.push(message);
      },
      log: message => {
        logged.push(message);
      },
    },
  };
};

import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { listAction } from '../../src/commands/list.mts';
import { makeTempDir, recorderOf, removeTempDirs, seedPantryFile } from '../fixtures.mts';

describe('listAction', () => {
  afterEach(removeTempDirs);

  it('prints a table of every item, sorted by name, under a header', () => {
    const cwd = makeTempDir();
    seedPantryFile(join(cwd, 'pantry.json'));
    const { logged, output } = recorderOf();
    listAction({ options: { file: 'pantry.json' }, positionals: [] }, { cwd, output });
    const lines = (logged.at(0) ?? '').split('\n');
    expect(logged).toHaveLength(1);
    expect(lines).toHaveLength(3);
    expect(lines.at(0)).toMatch(/^NAME\s+STOCK\s+THRESHOLD\s+PRICE$/);
    expect(lines.at(1)).toMatch(/^Flour\s+2 kg\s+1 kg\s+\$2\.50$/);
    expect(lines.at(2)).toMatch(/^Rice\s+500 g\s+1 kg\s+\$2\.50$/);
  });

  it('prints only the items needing reorder under --low', () => {
    const cwd = makeTempDir();
    seedPantryFile(join(cwd, 'pantry.json'));
    const { logged, output } = recorderOf();
    listAction({ options: { file: 'pantry.json', low: true }, positionals: [] }, { cwd, output });
    const lines = (logged.at(0) ?? '').split('\n');
    expect(lines).toHaveLength(2);
    expect(lines.at(1)).toMatch(/^Rice\s+500 g/);
  });

  it('reads larder.json in the working directory when no file is given', () => {
    const cwd = makeTempDir();
    seedPantryFile(join(cwd, 'larder.json'));
    const { logged, output } = recorderOf();
    listAction({ options: {}, positionals: [] }, { cwd, output });
    expect(logged.at(0)).toMatch(/Flour/);
  });
});

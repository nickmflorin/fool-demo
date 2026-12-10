import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { runCli } from '../../src/cli/run.mts';
import { makeTempDir, recorderOf, removeTempDirs, seedPantryFile } from '../fixtures.mts';

describe('runCli', () => {
  afterEach(removeTempDirs);

  it.each<[string, readonly string[]]>([
    ['no command is given', []],
    ['the command is unknown', ['bake']],
  ])('prints the usage and exits 2 when %s', (_label, argv) => {
    const { errors, output } = recorderOf();
    expect(runCli(argv, { cwd: makeTempDir(), output })).toBe(2);
    expect(errors).toStrictEqual(['Usage: larder <list|restock> [options]']);
  });

  it('runs list and exits 0', () => {
    const cwd = makeTempDir();
    seedPantryFile(join(cwd, 'pantry.json'));
    const { logged, output } = recorderOf();
    expect(runCli(['list', '--low', '--file', 'pantry.json'], { cwd, output })).toBe(0);
    expect(logged.join('\n')).toMatch(/Rice/);
  });

  it('runs restock and exits 0', () => {
    const cwd = makeTempDir();
    seedPantryFile(join(cwd, 'pantry.json'));
    const { logged, output } = recorderOf();
    const argv = ['restock', 'flour', '1', 'kg', '--file', 'pantry.json'];
    expect(runCli(argv, { cwd, output })).toBe(0);
    expect(logged).toStrictEqual(['Flour: 3 kg']);
  });

  it.each<[string, readonly string[]]>([
    ['list takes an unknown option', ['list', '--bogus']],
    ['restock is missing its arguments', ['restock', 'flour']],
  ])('exits 2 and reports the problem when %s', (_label, argv) => {
    const { errors, output } = recorderOf();
    expect(runCli(argv, { cwd: makeTempDir(), output })).toBe(2);
    expect(errors).toHaveLength(1);
  });

  it('prints the help of a command and exits 0', () => {
    const { logged, output } = recorderOf();
    expect(runCli(['list', '--help'], { cwd: makeTempDir(), output })).toBe(0);
    expect(logged.join('\n')).toMatch(/--low/);
  });

  it('reports a failure as an error and exits 1', () => {
    const { errors, output } = recorderOf();
    const argv = ['list', '--file', 'missing.json'];
    expect(runCli(argv, { cwd: makeTempDir(), output })).toBe(1);
    expect(errors.join('\n')).toMatch(/ENOENT/);
  });
});

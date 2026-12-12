import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { OpenPullRequest, PlantedFailure } from '../../ci/types.mts';

import { PlantedTrailer, plantFailure } from '../../ci/planted-failure.mts';
import { plantWith } from '../../trouble/plant.mts';

const Branch = 'feat/stock';

const SpecPath = 'packages/pantry/tests/stock.test.mts';

const SourcePath = 'packages/pantry/src/stock.mts';

const PullRequest: OpenPullRequest = {
  author: 'presenter',
  baseRef: 'main',
  headRef: Branch,
  headSha: 'a'.repeat(40),
  isCrossRepository: false,
  isDraft: false,
  number: 11,
};

describe('the planted CI failure', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'planted-failure-'));
  });

  afterEach(() => {
    rmSync(root, { force: true, recursive: true });
  });

  describe('plantFailure', () => {
    const git = (...args: string[]): string =>
      execFileSync('git', args, { cwd: join(root, 'work'), encoding: 'utf8' }).trim();

    const commit = (files: Readonly<Record<string, string>>, message: string): void => {
      for (const [path, text] of Object.entries(files)) {
        const absolute = join(root, 'work', path);
        mkdirSync(dirname(absolute), { recursive: true });
        writeFileSync(absolute, text);
      }
      git('add', '.');
      git('commit', '--quiet', '-m', message);
    };

    const pushBranch = (files: Readonly<Record<string, string>>): void => {
      git('switch', '--quiet', '-c', Branch);
      commit(files, 'feat: stock');
      git('push', '--quiet', 'origin', Branch);
    };

    const planted = (): null | PlantedFailure =>
      plantFailure(PullRequest, {
        cwd: join(root, 'work'),
        plant: plantWith(process.env),
      });

    beforeEach(() => {
      execFileSync('git', ['init', '--quiet', '--bare', join(root, 'remote.git')]);
      execFileSync('git', ['init', '--quiet', '-b', 'main', join(root, 'work')]);
      git('config', 'user.name', 'Presenter');
      git('config', 'user.email', 'presenter@example.com');
      git('config', 'commit.gpgsign', 'false');
      git('remote', 'add', 'origin', join(root, 'remote.git'));
      commit({ 'clis/larder/tests/other.test.mts': 'expect(1).toBe(1);\n' }, 'base');
      git('push', '--quiet', 'origin', 'main');
    });

    it('pushes one commit on top of the branch that breaks a spec the branch changed', () => {
      pushBranch({
        [SourcePath]: 'export const stock = 2;\n',
        [SpecPath]: 'expect(stock).toBe(2);\n',
      });
      const before = git('rev-parse', Branch);

      const failure = planted();

      expect(failure).toMatchObject({ defect: 'failing-assertion', file: SpecPath, line: 1 });
      git('fetch', '--quiet', 'origin');
      expect(git('rev-parse', `origin/${Branch}`)).toBe(failure?.commit);
      expect(git('rev-parse', `origin/${Branch}^`)).toBe(before);
      expect(git('log', '-1', '--format=%B', `origin/${Branch}`)).toBe(
        `test: update an expected value\n\n${PlantedTrailer}`,
      );
      expect(git('show', `origin/${Branch}:${SpecPath}`)).toBe('expect(stock).toBe(3);');
    });

    it('breaks the types of the changed source where no changed spec takes a defect', () => {
      pushBranch({ [SourcePath]: 'export const stock = 2;\n' });

      expect(planted()).toMatchObject({ defect: 'type-error', file: SourcePath });
    });

    it('passes over a file the branch deleted', () => {
      git('switch', '--quiet', '-c', Branch);
      git('rm', '--quiet', 'clis/larder/tests/other.test.mts');
      commit({ [SourcePath]: 'export const stock = 2;\n' }, 'refactor: stock');
      git('push', '--quiet', 'origin', Branch);

      expect(planted()).toMatchObject({ defect: 'type-error', file: SourcePath });
    });

    it('plants nothing where the branch changed no product file', () => {
      pushBranch({ 'README.md': 'Stock\n' });

      expect(planted()).toBeNull();
      expect(git('rev-parse', `origin/${Branch}`)).toBe(git('rev-parse', Branch));
    });
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { RunEnvironment } from '../../ci/runner.mts';
import type { OpenPullRequest, PlantedFailure } from '../../ci/types.mts';

import { CiStateFile } from '../../ci/state.mts';
import { CiWatcher } from '../../ci/watch.mts';

const SpecPath = 'packages/pantry/tests/stock.test.mts';

const PullRequest: OpenPullRequest = {
  author: 'presenter',
  baseRef: 'main',
  headRef: 'feat/stock',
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

  describe('CiWatcher', () => {
    const failure: PlantedFailure = {
      commit: 'b'.repeat(40),
      defect: 'failing-assertion',
      file: SpecPath,
      line: 1,
    };

    const watcherOver = (
      open: readonly OpenPullRequest[],
      {
        ciFailures = 1,
        plantOn = () => failure,
      }: { ciFailures?: number; plantOn?: () => null | PlantedFailure } = {},
    ) => {
      const state = CiStateFile.at(join(root, 'state.json'));
      const lines: string[] = [];
      const plants: number[] = [];
      const environment: RunEnvironment = {
        emit: () => undefined,
        github: {
          listOpenPullRequests: async () => open,
          pullRequest: async () => PullRequest,
          setStatus: async () => {
            await Promise.resolve();
          },
          viewer: async () => 'presenter',
        },
        now: () => 0,
        pullRequestUrl: () => null,
        root,
        shell: { run: async () => ({ code: 0, stderr: '', stdout: '' }) },
        sleep: async () => {
          await Promise.resolve();
        },
        state,
        temporaryDirectory: root,
      };
      const watcher = CiWatcher.of(environment, {
        ciFailures,
        intervalSeconds: 1,
        log: line => lines.push(line),
        plant: ({ number }) => {
          plants.push(number);
          return plantOn();
        },
        readWorkflow: () => ({ baseBranches: ['main'], jobs: [], workspaces: [] }),
        signal: new AbortController().signal,
      });
      const started = () => lines.filter(line => line.includes('running CI'));
      return { plants, started, state, watcher };
    };

    it('plants on the first pull request only, and leaves its run to the new head', async () => {
      expect.hasAssertions();

      const { plants, started, state, watcher } = watcherOver([
        PullRequest,
        { ...PullRequest, headRef: 'feat/other', number: 12 },
      ]);

      await watcher.poll();

      expect(plants).toStrictEqual([11]);
      expect(state.read().planted).toStrictEqual({ '11': failure });
      expect(started()).toStrictEqual([expect.stringContaining('#12: running CI')]);
    });

    it('plants nothing under a profile that asks for no failure', async () => {
      expect.hasAssertions();

      const { plants, started, watcher } = watcherOver([PullRequest], { ciFailures: 0 });

      await watcher.poll();

      expect(plants).toStrictEqual([]);
      expect(started()).toHaveLength(1);
    });

    it.each([
      ['the teammate opened', { author: 'teammate' }],
      ['comes from a fork', { isCrossRepository: true }],
    ])('never plants on a pull request that %s', async (_name, extra) => {
      expect.hasAssertions();

      const { plants, started, watcher } = watcherOver([{ ...PullRequest, ...extra }]);

      await watcher.poll();

      expect(plants).toStrictEqual([]);
      expect(started()).toHaveLength(1);
    });

    it('runs CI as it stands where the plant cannot be made', async () => {
      expect.hasAssertions();

      const { started, state, watcher } = watcherOver([PullRequest], {
        plantOn: () => {
          throw new Error('the branch moved');
        },
      });

      await watcher.poll();

      expect(state.read().planted).toStrictEqual({});
      expect(started()).toHaveLength(1);
    });

    it('plants again once a reset has cleared the runs', async () => {
      expect.hasAssertions();

      const { plants, state, watcher } = watcherOver([PullRequest]);
      await watcher.poll();
      state.clearRuns();

      await watcher.poll();

      expect(plants).toStrictEqual([11, 11]);
    });
  });
});

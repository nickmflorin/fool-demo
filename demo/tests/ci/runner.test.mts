import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { RunEnvironment } from '../../ci/runner.mts';
import type { CiEvent, ICiGitHub, IShell, OpenPullRequest, ShellResult } from '../../ci/types.mts';

import { SimulatedRun } from '../../ci/runner.mts';
import { CiStateFile } from '../../ci/state.mts';

const RepositoryCiYaml = readFileSync(
  fileURLToPath(new URL('../../../.github/workflows/ci.yml', import.meta.url)),
  'utf8',
);

const Sha = 'a'.repeat(40);

const PullRequest: OpenPullRequest = {
  author: 'presenter',
  baseRef: 'main',
  headRef: 'feat/extract-stock-level',
  headSha: Sha,
  isCrossRepository: false,
  isDraft: false,
  number: 16,
};

const FailureSummary =
  '1 failing test in stock-level.test.mts (stockLevelOf reads no stock); ' +
  '1 lint error in stock-level.mts:18 (eqeqeq)';

const ok = (stdout = ''): ShellResult => ({ code: 0, stderr: '', stdout });

const write = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

interface Fixture {
  readonly commands: string[];
  readonly environment: RunEnvironment;
  readonly events: CiEvent[];
  readonly state: CiStateFile;
  readonly statuses: Parameters<ICiGitHub['setStatus']>[0][];
}

const fixture = ({ isOnMain = false, lintError = true, testFails = true } = {}): Fixture => {
  const scratch = mkdtempSync(join(tmpdir(), 'ci-run-'));
  const commands: string[] = [];
  const events: CiEvent[] = [];
  const statuses: Parameters<ICiGitHub['setStatus']>[0][] = [];
  let worktree = '';
  const shell: IShell = {
    run: async (command, args) => {
      const line = `${command} ${args.join(' ')}`;
      commands.push(line);
      if (line.includes('merge-base --is-ancestor')) {
        return { ...ok(), code: isOnMain ? 0 : 1 };
      }
      if (line.startsWith('git show')) {
        return ok(RepositoryCiYaml);
      }
      if (line.includes('worktree add')) {
        worktree = args[args.length - 2] ?? '';
        write(join(worktree, '.github/workflows/ci.yml'), RepositoryCiYaml);
        write(
          join(worktree, 'packages/units/package.json'),
          JSON.stringify({ name: '@larder/units' }),
        );
        write(
          join(worktree, 'packages/pantry/package.json'),
          JSON.stringify({
            dependencies: { '@larder/units': 'workspace:*' },
            name: '@larder/pantry',
          }),
        );
        write(join(worktree, 'packages/pantry/src/stock-level.mts'), 'x');
        return ok();
      }
      if (line.startsWith('git diff')) {
        return ok(
          'packages/pantry/src/stock-level.mts\npackages/pantry/tests/stock-level.test.mts\n',
        );
      }
      if (command === 'node') {
        mkdirSync(join(worktree, 'node_modules'), { recursive: true });
        return ok();
      }
      if (line.includes('exec eslint')) {
        const messages = lintError
          ? [
              {
                line: 18,
                message: "Expected '===' and instead saw '=='.",
                ruleId: 'eqeqeq',
                severity: 2,
              },
            ]
          : [];
        return {
          code: lintError ? 1 : 0,
          stderr: '',
          stdout: JSON.stringify([
            { filePath: join(worktree, 'packages/pantry/src/stock-level.mts'), messages },
          ]),
        };
      }
      if (line.includes('exec vitest')) {
        const output =
          args
            .find(argument => argument.startsWith('--outputFile='))
            ?.slice('--outputFile='.length) ?? '';
        const assertion = testFails
          ? {
              failureMessages: ["AssertionError: expected 'low' to be 'out'"],
              fullName: 'stockLevelOf reads no stock',
              status: 'failed',
            }
          : { failureMessages: [], fullName: 'stockLevelOf reads no stock', status: 'passed' };
        writeFileSync(
          output,
          JSON.stringify({
            testResults: [
              {
                assertionResults: [assertion],
                name: join(worktree, 'packages/pantry/tests/stock-level.test.mts'),
                status: testFails ? 'failed' : 'passed',
              },
            ],
          }),
        );
        return { ...ok(), code: testFails ? 1 : 0 };
      }
      return ok();
    },
  };
  const state = CiStateFile.at(join(scratch, 'state.json'));
  const environment: RunEnvironment = {
    emit: event => {
      events.push(event);
    },
    github: {
      listOpenPullRequests: async () => [PullRequest],
      pullRequest: async () => PullRequest,
      setStatus: async status => {
        statuses.push(status);
      },
      viewer: async () => 'presenter',
    },
    now: () => Date.now(),
    pullRequestUrl: number => `https://github.com/o/r/pull/${number}`,
    root: scratch,
    shell,
    sleep: async () => {
      await Promise.resolve();
    },
    state,
    temporaryDirectory: scratch,
  };
  return { commands, environment, events, state, statuses };
};

const run = (environment: RunEnvironment) =>
  SimulatedRun.of(environment, {
    attempt: 1,
    pace: 'instant',
    pullRequest: PullRequest,
    signal: new AbortController().signal,
  }).execute();

describe('SimulatedRun', () => {
  it('reports pending, then a failure that names the failing test and the lint error', async () => {
    expect.hasAssertions();

    const { environment, statuses } = fixture();
    const outcome = await run(environment);
    const expected = `${FailureSummary} (simulated CI)`;
    expect(outcome).toStrictEqual({ description: expected, kind: 'finished', passed: false });
    expect(statuses.map(({ context, state }) => `${context}:${state}`)).toStrictEqual([
      'checks:pending',
      'ci-success:pending',
      'checks:failure',
      'ci-success:failure',
    ]);
    expect(statuses.at(-1)).toMatchObject({
      description: expected,
      sha: Sha,
      targetUrl: 'https://github.com/o/r/pull/16',
    });
  });

  it('emits the run and its failed steps, and removes the worktree', async () => {
    expect.hasAssertions();

    const { commands, environment, events } = fixture();
    await run(environment);
    expect(events.filter(event => event.kind === 'check.run')).toStrictEqual([
      {
        agentId: null,
        check: 'ci',
        detail: 'Running CI on aaaaaaa',
        kind: 'check.run',
        pullRequest: 16,
        state: 'started',
      },
      {
        agentId: null,
        check: 'ci',
        detail: FailureSummary,
        kind: 'check.run',
        pullRequest: 16,
        state: 'failed',
      },
    ]);
    const failedSteps = events.flatMap(event =>
      event.kind === 'ci.step' && event.state === 'failed' ? [event.step] : [],
    );
    expect(failedSteps).toStrictEqual([
      'ESLint',
      'Tests',
      'Require every needed job to have passed',
    ]);
    expect(commands.some(line => line.includes('worktree remove --force'))).toBe(true);
  });

  it('passes when the checks pass, and names the workspaces it checked', async () => {
    expect.hasAssertions();

    const { environment, statuses } = fixture({ lintError: false, testFails: false });
    expect(await run(environment)).toMatchObject({ passed: true });
    expect(statuses.at(-1)).toMatchObject({
      description: 'All checks passed for @larder/pantry (simulated CI)',
      state: 'success',
    });
  });

  it('never posts a status on a commit that is already on main', async () => {
    expect.hasAssertions();

    const { environment, statuses } = fixture({ isOnMain: true });
    expect(await run(environment)).toMatchObject({ kind: 'skipped' });
    expect(statuses).toStrictEqual([]);
  });

  it('reports a forced failure with the presenter reason, though the checks pass', async () => {
    expect.hasAssertions();

    const { environment, state, statuses } = fixture({ lintError: false, testFails: false });
    state.setOverride(16, 'fail', 'Flaky network in the payments spec', new Date());
    expect(await run(environment)).toMatchObject({ passed: false });
    expect(statuses.at(-2)).toMatchObject({
      context: 'checks',
      description: 'Flaky network in the payments spec (simulated CI)',
      state: 'failure',
    });
    expect(state.read().overrides).toStrictEqual({});
  });

  it('reports a forced pass, though the checks fail', async () => {
    expect.hasAssertions();

    const { environment, state, statuses } = fixture();
    state.setOverride(16, 'pass', null, new Date());
    expect(await run(environment)).toMatchObject({ passed: true });
    expect(statuses.at(-1)).toMatchObject({ state: 'success' });
  });

  it('skips a stacked pull request without a status', async () => {
    expect.hasAssertions();

    const { environment, statuses } = fixture();
    const outcome = await SimulatedRun.of(environment, {
      attempt: 1,
      pace: 'instant',
      pullRequest: { ...PullRequest, baseRef: 'feat/other' },
      signal: new AbortController().signal,
    }).execute();
    expect(outcome).toMatchObject({ kind: 'skipped' });
    expect(statuses).toStrictEqual([]);
  });

  it('marks both checks cancelled with the reason the run was stopped for', async () => {
    expect.hasAssertions();

    const { environment, events, state, statuses } = fixture();
    const controller = new AbortController();
    controller.abort('a newer push superseded this run');
    expect(
      await SimulatedRun.of(environment, {
        attempt: 1,
        pace: 'instant',
        pullRequest: PullRequest,
        signal: controller.signal,
      }).execute(),
    ).toStrictEqual({ kind: 'cancelled' });
    expect(
      statuses.map(
        ({ context, description, state: status }) => `${context}:${status}:${description}`,
      ),
    ).toStrictEqual([
      'checks:error:Cancelled: a newer push superseded this run (simulated CI)',
      'ci-success:error:Cancelled: a newer push superseded this run (simulated CI)',
    ]);
    expect(events.at(-1)).toMatchObject({ kind: 'ci.run', state: 'cancelled' });
    expect(state.lastRun(16)).toMatchObject({ state: 'error' });
  });

  it('records the run in the state file', async () => {
    expect.hasAssertions();

    const { environment, state } = fixture();
    await run(environment);
    expect(state.lastRun(16)).toMatchObject({ attempt: 1, headSha: Sha, state: 'failure' });
    expect(existsSync(join(environment.root, 'state.json'))).toBe(true);
  });
});

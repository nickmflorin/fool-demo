import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, assert, beforeEach, describe, expect, it } from 'vitest';
import type { Result } from '@tooling/lib/errors';

import type { Line, PeerAccess, PlanLine, StatusLine, StepLine } from '../scenario/types.mts';

import { CiStateFile, ciStatePathOf } from '../ci/state.mts';
import { RecordingMarkerPath } from '../recorder/config/run-recording.mts';
import { ScenarioError } from '../scenario/errors.mts';
import { LockFilePath, ScenarioLock } from '../scenario/lock.mts';
import { Scenario } from '../scenario/scenario.mts';

import { BaseSha, FakeGit, FakeRepository, Peer, Presenter } from './fakes.mts';

const MissingToken: PeerAccess = { skipReason: 'the token file is missing' };

const stepsOf = (lines: readonly Line[]): StepLine[] =>
  lines.filter((line): line is StepLine => line.kind === 'step');

const statesOf = (lines: readonly Line[], id: string): string[] =>
  stepsOf(lines)
    .filter(step => step.id === id)
    .map(({ state }) => state);

describe('Scenario', () => {
  let root: string;
  let repository: FakeRepository;
  let git: FakeGit;
  let lines: Line[];

  const scenario = (
    peer: PeerAccess = MissingToken,
    presenter = Presenter,
    failAt = '',
  ): Scenario =>
    Scenario.of({
      checkoutRoot: join(root, 'own-worktree'),
      failAt,
      git,
      github: repository.clientFor(presenter),
      mainCheckoutRoot: root,
      now: () => new Date('2026-12-10T12:00:00Z'),
      peer,
      report: line => {
        lines.push(line);
      },
      repository: { owner: 'presenter', repo: 'fool-demo' },
      tokenPresent: 'github' in peer,
    });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'scenario-'));
    repository = new FakeRepository();
    git = new FakeGit();
    lines = [];
  });

  afterEach(() => {
    rmSync(root, { force: true, recursive: true });
  });

  const peerAccess = (): PeerAccess => ({ github: repository.clientFor(Peer) });

  const lockOf = () => ScenarioLock.at(root).read();

  describe('status', () => {
    it('reports an unseeded repository with no base, no teammate and no CI', () => {
      const result = scenario().status();

      expect(result).toStrictEqual({ data: 'The scenario is not seeded.' });
      expect(lines).toStrictEqual([
        {
          base: '',
          branches: 0,
          ci: { lastConclusion: null, workflowRegistered: false },
          issues: { closed: 0, open: 0 },
          kind: 'status',
          mainAheadOfBase: 0,
          peer: { collaborator: false, login: 'nicksfriend-ai', tokenPresent: false },
          pullRequests: { closed: 0, merged: 0, open: 0 },
          seeded: false,
        } satisfies StatusLine,
      ]);
    });

    it('counts what the repository holds once it is seeded', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);
      repository.commitsAhead.push({ sha: 'abc', subject: 'feat: something' });
      repository.workflows.push({ name: 'CI', path: '.github/workflows/ci.yml' });
      repository.workflowRuns.push({
        conclusion: 'failure',
        createdAt: '',
        headSha: '',
        id: 1,
        path: '.github/workflows/ci.yml',
        status: 'completed',
        updatedAt: '',
      });
      scenario(peerAccess()).seed();
      lines.length = 0;

      scenario(peerAccess()).status();

      expect(lines).toStrictEqual([
        {
          base: BaseSha,
          branches: 0,
          ci: { lastConclusion: 'failure', workflowRegistered: true },
          issues: { closed: 0, open: 10 },
          kind: 'status',
          mainAheadOfBase: 1,
          peer: { collaborator: true, login: 'nicksfriend-ai', tokenPresent: true },
          pullRequests: { closed: 0, merged: 0, open: 0 },
          seeded: true,
        } satisfies StatusLine,
      ]);
    });

    it('reports the simulated CI run that ended last where GitHub Actions has run nothing', () => {
      repository.tags.set('seed-base', BaseSha);
      const ci = CiStateFile.at(ciStatePathOf(root));
      const run = {
        attempt: 1,
        description: '',
        headSha: 'abc',
        startedAt: '2026-12-10T12:00:00Z',
      };
      ci.recordRun({ ...run, endedAt: '2026-12-10T12:01:00Z', pullRequest: 14, state: 'failure' });
      ci.recordRun({ ...run, endedAt: '2026-12-10T12:02:00Z', pullRequest: 11, state: 'success' });
      ci.recordRun({ ...run, endedAt: null, pullRequest: 12, state: 'pending' });

      scenario().status();

      expect(lines.find(line => line.kind === 'status')).toMatchObject({
        ci: { lastConclusion: 'success' },
      });
    });
  });

  describe('markBase', () => {
    it('creates the tag at the head of main, then moves it when main moves', () => {
      scenario().markBase();
      repository.branches.set('main', 'moved');
      scenario().markBase();

      expect(repository.tags.get('seed-base')).toBe('moved');
      expect(statesOf(lines, 'mark-base')).toStrictEqual(['started', 'done', 'started', 'done']);
    });
  });

  describe('seed', () => {
    it('refuses where no base is marked', () => {
      const result = scenario().seed();

      expect(result.error?.message).toBe('The seed-base tag does not exist. Run mark-base first.');
      expect(existsSync(join(root, LockFilePath))).toBe(false);
    });

    const issueTitled = (title: string) => repository.issues.find(issue => issue.title === title);

    it('creates issues only: no branch, no pull request, and main where it was', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      const result = scenario(peerAccess()).seed();

      expect(result.data).toBe('Seeded 10 issues.');
      expect(repository.issues).toHaveLength(10);
      expect(repository.issues.every(({ isPullRequest }) => !isPullRequest)).toBe(true);
      expect(repository.pullRequests).toStrictEqual([]);
      expect([...repository.branches]).toStrictEqual([['main', BaseSha]]);
    });

    it('creates only the presenter issues and skips each teammate issue without a token', () => {
      repository.tags.set('seed-base', BaseSha);

      const result = scenario().seed();

      expect(result.data).toBe(
        "Seeded 6 issues. Skipped 4 issues of the teammate's: the token file is missing.",
      );
      expect(repository.issues.map(({ author }) => author)).toStrictEqual(
        Array.from({ length: 6 }, () => Presenter.login),
      );
      expect(statesOf(lines, 'issue:expiry-window')).toStrictEqual(['skipped']);
      expect(statesOf(lines, 'issue:api-stock-level')).toStrictEqual(['started', 'done']);
    });

    it('splits the ready issues between the two developers, each filing their own', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario(peerAccess()).seed();

      const titlesOf = (login: string) =>
        repository.issues
          .filter(({ assignees, author }) => author === login && assignees.includes(login))
          .map(({ title }) => title);

      expect(titlesOf(Presenter.login)).toStrictEqual([
        'An item exactly at its threshold is not flagged for reorder',
        'Round the reorder quantity up to the case size',
        'Add a shopping list endpoint to the API',
        "Extract an item's stock level into the pantry package",
        'Report the stock status from the API',
      ]);
      expect(titlesOf(Peer.login)).toStrictEqual([
        'Convert grams to ounces',
        'Format amounts under one major unit in minor units',
        'List the items that expire within a number of days',
        'Expose formatted money as its parts',
      ]);
    });

    it('assigns only the issue that needs a design to nobody, and none to two people', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario(peerAccess()).seed();

      expect(
        repository.issues
          .filter(({ assignees }) => assignees.length !== 1)
          .map(issue => issue.title),
      ).toStrictEqual(['Support several households in one pantry']);
    });

    it('says what each issue wants and never where or how the code changes', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario(peerAccess()).seed();

      const hints = /\.mts\b|## Approach|\bpackages\/|\bservices\/|\w+\(\)/;
      expect(repository.issues.filter(({ body }) => hints.test(body))).toStrictEqual([]);
    });

    it('marks every issue but the one that needs a design ready to pick up', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario(peerAccess()).seed();

      expect(
        repository.issues
          .filter(({ labels }) => !labels.includes('ready'))
          .map(({ labels }) => labels),
      ).toStrictEqual([['feature', 'needs-design']]);
    });

    it('states the number of the issue another one depends on, and only there', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.addIssue({
        assignees: [],
        author: 'someone',
        body: '',
        isPullRequest: false,
        labels: [],
        state: 'open',
        title: 'Already here',
      });
      repository.collaborators.push(Peer.login);

      scenario(peerAccess()).seed();

      const extract = issueTitled("Extract an item's stock level into the pantry package");
      const api = issueTitled('Report the stock status from the API');
      expect(extract?.number).toBe(10);
      expect(api?.body).toContain(`Depends on #${extract?.number} (`);
      expect(
        repository.issues
          .filter(({ body }) => body.includes('Depends on'))
          .map(({ title }) => title),
      ).toStrictEqual([api?.title]);
    });

    it('skips the teammate items where the token belongs to another account', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario({ github: repository.clientFor(Presenter) }).seed();

      expect(repository.issues.every(({ author }) => author === Presenter.login)).toBe(true);
      expect(stepsOf(lines).find(({ state }) => state === 'skipped')?.detail).toBe(
        "the teammate's token does not belong to nicksfriend-ai",
      );
    });

    it('skips the teammate items where the token has no scope that writes', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);
      repository.tokenScopes = [];

      expect(scenario(peerAccess()).seed().error).toBeUndefined();
      expect(repository.issues.every(({ author }) => author === Presenter.login)).toBe(true);
      expect(stepsOf(lines).find(({ state }) => state === 'skipped')?.detail).toBe(
        [
          "the teammate's token has neither the repo nor the public_repo scope,",
          'so GitHub refuses its writes',
        ].join(' '),
      );
    });

    it('acts as the teammate where the token reports no scopes header', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);
      repository.tokenScopes = null;

      scenario(peerAccess()).seed();

      expect(repository.issues.filter(({ author }) => author === Peer.login)).toHaveLength(4);
    });

    it('records what was open before it ran, and refuses to run twice', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.branches.set('feat/someone-else', 'sha');
      repository.addIssue({
        assignees: [],
        author: 'someone',
        body: '',
        isPullRequest: false,
        labels: [],
        state: 'open',
        title: 'Already here',
      });

      scenario().seed();
      const second = scenario().seed();

      expect(lockOf()).toMatchObject({
        base: BaseSha,
        preserved: { branches: ['feat/someone-else'], issues: [1], pullRequests: [] },
        repository: 'presenter/fool-demo',
        seededAt: '2026-12-10T12:00:00.000Z',
      });
      expect(second.error?.message).toBe(
        'The scenario is already seeded. Reset it before seeding again.',
      );
    });

    it('reads as not seeded after a seed that stopped partway, and refuses to seed over it', () => {
      repository.tags.set('seed-base', BaseSha);
      scenario().seed();
      const partial = lockOf();
      assert(partial !== null);
      ScenarioLock.at(root).write({ ...partial, incomplete: true });
      lines.length = 0;

      scenario().status();
      const again = scenario().seed();

      expect(lines.find(line => line.kind === 'status')).toMatchObject({ seeded: false });
      expect(again.error?.message).toBe(
        'An earlier seed or reset did not finish. Reset the scenario, then seed again.',
      );
    });

    it('leaves a finished lock unmarked, and reads a lock older than the marker as seeded', () => {
      repository.tags.set('seed-base', BaseSha);
      scenario().seed();

      expect(lockOf()).not.toHaveProperty('incomplete');
      expect(ScenarioLock.at(root).isComplete).toBe(true);
    });
  });

  describe('reset', () => {
    const seeded = (): void => {
      repository.tags.set('seed-base', BaseSha);
      repository.branches.set('feat/someone-else', 'sha');
      repository.addIssue({
        assignees: [],
        author: 'someone',
        body: '',
        isPullRequest: false,
        labels: [],
        state: 'open',
        title: 'Already here',
      });
      scenario().seed();
      repository.addPullRequest({ body: 'Closes #6', branch: 'feat/extract-stock-level' });
      repository.addPullRequest({
        base: 'feat/extract-stock-level',
        branch: 'feat/api-stock-level',
      });
      repository.branches.set('feat/no-pull-request', 'sha');
      repository.addIssue({
        assignees: [],
        author: 'someone',
        body: '',
        isPullRequest: false,
        labels: ['keep'],
        state: 'open',
        title: 'Filed later, kept',
      });
      lines.length = 0;
    };

    it('plans the seeded issues and everything a run made after them, and changes nothing', () => {
      seeded();

      const result = scenario().reset(false);

      expect(result).toStrictEqual({
        data: 'Nothing was changed. Run reset --yes to carry out this plan.',
      });
      expect(lines).toStrictEqual([
        {
          closes: { issues: [2, 3, 4, 5, 6, 7], pullRequests: [8, 9] },
          deletesBranches: ['feat/api-stock-level', 'feat/extract-stock-level'],
          discardsCommits: [],
          kind: 'plan',
          leavesAlone: {
            branches: ['feat/no-pull-request', 'feat/someone-else'],
            pullRequests: [],
          },
          movesMain: null,
        } satisfies PlanLine,
      ]);
      expect(repository.issues.every(({ state }) => state === 'open')).toBe(true);
      expect(existsSync(join(root, LockFilePath))).toBe(true);
    });

    it('keeps the head branch of a pull request labelled keep', () => {
      seeded();
      repository.pullRequests[0] = { ...repository.pullRequests[0], labels: ['keep'] };

      scenario().reset(false);

      expect(lines.at(0)).toMatchObject({
        closes: { pullRequests: [9] },
        deletesBranches: ['feat/api-stock-level'],
      });
    });

    it('closes and deletes with --yes, and leaves main alone when it is at the base', () => {
      seeded();
      git.worktrees.set('feat/extract-stock-level', join(root, '.claude/worktrees/stock'));
      git.worktrees.set('feat/api-stock-level', join(root, 'own-worktree'));
      git.worktrees.set('feat/someone-else', join(root, '.claude/worktrees/other'));
      mkdirSync(join(root, '.store/.data.local/pr-ledgers'), { recursive: true });
      writeFileSync(join(root, '.store/.data.local/pr-ledgers/9.json'), '{}');

      const result = scenario().reset(true);

      expect(result.data).toBe(
        [
          'Reset: closed 2 pull requests and 6 issues,',
          'deleted 2 branches, and main is at the base.',
        ].join(' '),
      );
      expect(
        repository.issues.filter(({ state }) => state === 'open').map(({ number }) => number),
      ).toStrictEqual([1, 10]);
      expect([...repository.branches.keys()]).toStrictEqual([
        'main',
        'feat/someone-else',
        'feat/no-pull-request',
      ]);
      expect(repository.branches.get('main')).toBe(BaseSha);
      expect(stepsOf(lines).findLast(({ id }) => id === 'move-main')).toMatchObject({
        detail: 'main is already at the base',
        state: 'done',
      });
    });

    it('clears the local run state with --yes, and never its own worktree', () => {
      seeded();
      git.worktrees.set('feat/extract-stock-level', join(root, '.claude/worktrees/stock'));
      git.worktrees.set('feat/api-stock-level', join(root, 'own-worktree'));
      git.worktrees.set('feat/someone-else', join(root, '.claude/worktrees/other'));
      mkdirSync(join(root, '.store/.data.local/pr-ledgers'), { recursive: true });
      writeFileSync(join(root, '.store/.data.local/pr-ledgers/9.json'), '{}');

      scenario().reset(true);

      expect(git.removedWorktrees).toStrictEqual([join(root, '.claude/worktrees/stock')]);
      expect(existsSync(join(root, '.store/.data.local/pr-ledgers'))).toBe(false);
      expect(existsSync(join(root, LockFilePath))).toBe(false);
    });

    it('forgets the simulated CI overrides and runs with --yes, and keeps its pace', () => {
      seeded();
      const ci = CiStateFile.at(ciStatePathOf(root));
      ci.setPace(20);
      ci.setOverride(14, 'fail', 'left from a rehearsal', new Date('2026-12-10T12:00:00Z'));

      scenario().reset(true);

      expect(ci.read()).toStrictEqual({ overrides: {}, pace: 20, planted: {}, runs: {} });
    });

    it('lists the commits it would discard and moves main back to the base', () => {
      seeded();
      repository.branches.set('main', 'merged');
      repository.commitsAhead.push({ sha: 'merged', subject: 'feat: merged during the demo' });

      scenario().reset(true);

      expect(lines.at(0)).toMatchObject({
        discardsCommits: [{ sha: 'merged', subject: 'feat: merged during the demo' }],
      });
      expect(repository.branches.get('main')).toBe(BaseSha);
    });

    it('keeps what an older seed preserved, whose lock also recorded pull requests', () => {
      seeded();
      writeFileSync(
        join(root, LockFilePath),
        JSON.stringify({
          ...lockOf(),
          items: {
            'issue:expiry-window': { kind: 'issue', number: 7 },
            'pullRequest:expiry-window': {
              branch: 'feat/expiry-window',
              kind: 'pullRequest',
              number: 12,
            },
          },
        }),
      );

      scenario().reset(true);

      expect(repository.issues.at(0)).toMatchObject({ state: 'open', title: 'Already here' });
      expect(repository.branches.has('feat/someone-else')).toBe(true);
    });

    it('keeps the branches and pull requests other sessions made after the seed', () => {
      seeded();
      git.worktrees.set('feat/sim-engine', join(root, '.claude/worktrees/engine'));
      repository.branches.set('feat/sim-engine', 'sha');
      const development = repository.addPullRequest({
        body: 'Closes #1',
        branch: 'fix/mission-control',
      });

      scenario().reset(true);

      expect([...repository.branches.keys()]).toStrictEqual(
        expect.arrayContaining(['feat/sim-engine', 'fix/mission-control']),
      );
      expect(repository.pullRequests.find(({ number }) => number === development)?.state).toBe(
        'open',
      );
      expect(git.removedWorktrees).toStrictEqual([]);
      expect(lines.at(0)).toMatchObject({
        leavesAlone: {
          branches: [
            'feat/no-pull-request',
            'feat/sim-engine',
            'feat/someone-else',
            'fix/mission-control',
          ],
          pullRequests: [development],
        },
      });
    });

    it('deletes a branch a run pushed for a seeded issue without opening a pull request', () => {
      seeded();
      repository.branches.set('feat/3-round-the-reorder-quantity-up', 'sha');
      repository.branches.set('feat/1-someone-elses-issue', 'sha');

      scenario().reset(false);

      expect(lines.at(0)).toMatchObject({
        deletesBranches: [
          'feat/3-round-the-reorder-quantity-up',
          'feat/api-stock-level',
          'feat/extract-stock-level',
        ],
      });
    });

    it('never deletes a branch that was there before the seed, even under a closed one', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.branches.set('feat/older', 'sha');
      scenario().seed();
      repository.addPullRequest({ body: 'Closes #1', branch: 'feat/older' });

      scenario().reset(true);

      expect(repository.pullRequests.at(0)?.state).toBe('closed');
      expect(repository.branches.has('feat/older')).toBe(true);
    });

    it('never deletes a branch for a pull request a fork opened under its name', () => {
      seeded();
      repository.addPullRequest({
        body: 'Closes #2',
        branch: 'feat/sim-engine',
        isCrossRepository: true,
      });

      scenario().reset(true);

      expect(repository.branches.has('feat/sim-engine')).toBe(true);
    });

    it('closes only scenario issues and deletes only pull request heads without a lock', () => {
      seeded();
      repository.branches.set('feat/3-round-the-reorder-quantity-up', 'sha');
      rmSync(join(root, LockFilePath));

      scenario().reset(false);

      expect(lines.at(0)).toMatchObject({
        closes: { issues: [2, 3, 4, 5, 6, 7], pullRequests: [8, 9] },
        deletesBranches: ['feat/api-stock-level', 'feat/extract-stock-level'],
        leavesAlone: {
          branches: [
            'feat/3-round-the-reorder-quantity-up',
            'feat/no-pull-request',
            'feat/someone-else',
          ],
        },
      });
    });

    it('takes no branch for a run because a number in its name matches a seeded issue', () => {
      seeded();
      repository.branches.set('ui/2-column-grid', 'sha');
      repository.branches.set('feat/2-column-grid', 'sha');
      repository.addPullRequest({ body: 'Closes #1', branch: 'fix/7-day-window' });

      scenario().reset(false);

      expect(lines.at(0)).toMatchObject({
        closes: { pullRequests: [8, 9] },
        deletesBranches: ['feat/api-stock-level', 'feat/extract-stock-level'],
      });
    });

    it('reads as not seeded once it has stopped partway, and finishes when run again', () => {
      seeded();
      git.worktrees.set('feat/api-stock-level', join(root, '.claude/worktrees/api'));
      git.worktrees.set('feat/extract-stock-level', join(root, '.claude/worktrees/stock'));

      const stopped = scenario(MissingToken, Presenter, 'close-issue:3').reset(true);
      scenario().status();
      const status = lines.find(line => line.kind === 'status');
      const finished = scenario().reset(true);

      expect(stopped.error?.message).toBe('Failed at close-issue:3, as --fail-at asked.');
      expect(status).toMatchObject({ seeded: false });
      expect(git.removedWorktrees).toStrictEqual([
        join(root, '.claude/worktrees/api'),
        join(root, '.claude/worktrees/stock'),
      ]);
      expect(finished.error).toBeUndefined();
    });

    it('plans while a run is being recorded, and refuses to carry the plan out', () => {
      seeded();
      const marker = join(root, RecordingMarkerPath);
      mkdirSync(join(marker, '..'), { recursive: true });
      writeFileSync(marker, '{}');

      expect(scenario().reset(false).error).toBeUndefined();
      expect(scenario().reset(true).error?.message).toBe('A run is being recorded.');
      expect(repository.issues.every(({ state }) => state === 'open')).toBe(true);
    });

    it('keeps the recorded runs', () => {
      seeded();
      const recorded = join(root, '.store/.data.local/mission-control/runs/take-1.jsonl');
      mkdirSync(join(recorded, '..'), { recursive: true });
      writeFileSync(recorded, '{}');

      scenario().reset(true);

      expect(existsSync(recorded)).toBe(true);
    });

    it('refuses where no base is marked', () => {
      const result = scenario().reset(true);

      expect(result.error?.message).toBe('The seed-base tag does not exist. Run mark-base first.');
    });
  });

  describe('restart', () => {
    const afterRun = (subject: string): void => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);
      scenario(peerAccess()).seed();
      repository.addPullRequest({ body: 'Closes #1', branch: 'feat/1-low-stock' });
      repository.branches.set('main', 'merged');
      repository.commitsAhead.push({ sha: 'merged00', subject });
      lines.length = 0;
    };

    it('resets what a run made and files the issues again', () => {
      afterRun('fix(pantry): flag an item at its threshold (#11)');

      const result = scenario(peerAccess()).restart(true);

      expect(result.data).toBe(
        [
          'Reset: closed 1 pull request and 10 issues, deleted 1 branch, and main is at the base.',
          'Seeded 10 issues.',
        ].join(' '),
      );
      expect(repository.branches.get('main')).toBe(BaseSha);
      expect(lockOf()?.items['issue:low-stock-boundary']).toStrictEqual({ number: 12 });
    });

    it('changes nothing without --yes', () => {
      afterRun('fix(pantry): flag an item at its threshold (#11)');

      scenario(peerAccess()).restart(false);

      expect(lines.map(({ kind }) => kind)).toStrictEqual(['plan']);
      expect(repository.issues.every(({ state }) => state === 'open')).toBe(true);
    });

    it.each(['feat(demo): work a session landed', 'feat(demo): work a session landed (#99)'])(
      'changes nothing where main holds a commit no run merged: %s',
      subject => {
        afterRun(subject);

        const result = scenario(peerAccess()).restart(true);

        expect(result.error?.message).toBe(
          'main holds 1 commit that no demo run merged (merged0).',
        );
        expect(repository.branches.get('main')).toBe('merged');
        expect(repository.issues.every(({ state }) => state === 'open')).toBe(true);
      },
    );

    describe('where a run was merged with a merge commit', () => {
      beforeEach(() => {
        afterRun('fix(pantry): flag an item at its threshold');
        repository.commitsAhead.splice(
          0,
          repository.commitsAhead.length,
          { parents: [BaseSha], sha: 'others00', subject: 'feat(demo): landed' },
          { parents: ['others00'], sha: 'work0000', subject: 'fix(pantry): flag the item' },
          {
            parents: ['others00', 'work0000'],
            sha: 'merge000',
            subject: `Merge pull request #11 from ${Presenter.login}/feat/1-low-stock`,
          },
        );
      });

      it("names only the other work, never the run's own commits inside the merge", () => {
        expect(scenario(peerAccess()).restart(true).error?.message).toBe(
          'main holds 1 commit that no demo run merged (others0).',
        );
      });

      it('marks the base once the merge commit is reverted', () => {
        const before = scenario(peerAccess()).markBase();
        repository.commitsAhead.push({
          parents: ['merge000'],
          sha: 'revert00',
          subject: `Revert "Merge pull request #11 from ${Presenter.login}/feat/1-low-stock"`,
        });

        expect(before.error?.message).toContain('work a demo run merged (merge00)');
        expect(scenario(peerAccess()).markBase().error).toBeUndefined();
      });
    });

    describe('where main holds a run merge and other work', () => {
      const landed = { sha: 'landed00', subject: 'feat(demo): landed' };
      const reverting = {
        sha: 'revert00',
        subject: 'Revert "fix(pantry): flag an item at its threshold (#11)"',
      };

      const fixOf = (result: Result<string, Error>): null | string | undefined =>
        result.error instanceof ScenarioError ? result.error.fix : null;

      beforeEach(() => {
        afterRun('fix(pantry): flag an item at its threshold (#11)');
      });

      it('says to revert the run merge before marking the base', () => {
        repository.commitsAhead.push(landed);

        expect(fixOf(scenario(peerAccess()).restart(true))).toContain(
          'first revert what the run merged (merged0) on main',
        );

        repository.commitsAhead.push(reverting);

        expect(fixOf(scenario(peerAccess()).restart(true))).toBe(
          'To keep them, run `yarn workspace @larder/demo scenario mark-base`, and run this again.',
        );
      });

      it('refuses to mark the base until the run merge is reverted', () => {
        const alone = scenario(peerAccess()).markBase();
        repository.commitsAhead.push(landed);
        const both = scenario(peerAccess()).markBase();
        const before = repository.tags.get('seed-base');
        repository.commitsAhead.push(reverting);

        expect(fixOf(alone)).toBe('Reset the scenario to drop it.');
        expect(fixOf(both)).toContain('Revert those commits on main');
        expect(before).toBe(BaseSha);
        expect(scenario(peerAccess()).markBase().error).toBeUndefined();
      });
    });

    it('changes nothing where either account could not file its issues', () => {
      afterRun('fix(pantry): flag an item at its threshold (#11)');

      const noToken = scenario().restart(true);
      const wrongAccount = scenario(peerAccess(), Peer).restart(true);
      repository.collaborators.length = 0;
      const notInvited = scenario(peerAccess()).restart(true);

      expect(noToken.error?.message).toBe(
        "The teammate's issues cannot be filed: the token file is missing.",
      );
      expect(wrongAccount.error?.message).toBe('gh is signed in as the teammate, nicksfriend-ai.');
      expect(notInvited.error?.message).toBe(
        [
          "The teammate's issues cannot be filed:",
          'nicksfriend-ai has not accepted the invitation to the repository.',
        ].join(' '),
      );
      expect(lines).toStrictEqual([]);
      expect(repository.issues.every(({ state }) => state === 'open')).toBe(true);
    });

    it('changes nothing while a run is being recorded', () => {
      afterRun('fix(pantry): flag an item at its threshold (#11)');
      const marker = join(root, RecordingMarkerPath);
      mkdirSync(join(marker, '..'), { recursive: true });
      writeFileSync(marker, '{}');

      const result = scenario(peerAccess()).restart(true);

      expect(result.error?.message).toBe('A run is being recorded.');
      expect(lines).toStrictEqual([]);
      expect(repository.issues.every(({ state }) => state === 'open')).toBe(true);
    });
  });
});

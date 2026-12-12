import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Line, PeerAccess, PlanLine, StatusLine, StepLine } from '../scenario/types.mts';

import { CiStateFile, ciStatePathOf } from '../ci/state.mts';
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

  const scenario = (peer: PeerAccess = MissingToken): Scenario =>
    Scenario.of({
      checkoutRoot: join(root, 'own-worktree'),
      git,
      github: repository.clientFor(Presenter),
      mainCheckoutRoot: root,
      now: () => new Date('2026-12-10T12:00:00Z'),
      patchesDirectory: '/patches',
      peer,
      report: line => {
        lines.push(line);
      },
      repository: { owner: 'presenter', repo: 'fool-demo' },
      tokenPresent: 'token' in peer,
      wait: async () => {
        await Promise.resolve();
      },
    });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'scenario-'));
    repository = new FakeRepository();
    git = new FakeGit(repository);
    lines = [];
  });

  afterEach(() => {
    rmSync(root, { force: true, recursive: true });
  });

  const peerAccess = () => ({
    github: repository.clientFor(Peer),
    token: 'peer-token-value',
  });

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
          branches: 5,
          ci: { lastConclusion: 'failure', workflowRegistered: true },
          issues: { closed: 0, open: 10 },
          kind: 'status',
          mainAheadOfBase: 1,
          peer: { collaborator: true, login: 'nicksfriend-ai', tokenPresent: true },
          pullRequests: { closed: 0, merged: 0, open: 5 },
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

    it('creates only the presenter items and skips each teammate item without a token', () => {
      repository.tags.set('seed-base', BaseSha);

      const result = scenario().seed();

      expect(result.data).toBe(
        [
          'Seeded 7 issues and 2 pull requests.',
          "Skipped 10 steps of the teammate's: the token file is missing.",
        ].join(' '),
      );
      expect(repository.issues.map(({ author }) => author)).toStrictEqual(
        Array.from({ length: 9 }, () => Presenter.login),
      );
      expect(
        repository.pullRequests.map(({ baseBranch, headBranch }) => [headBranch, baseBranch]),
      ).toStrictEqual([
        ['feat/extract-stock-level', 'main'],
        ['feat/api-stock-level', 'feat/extract-stock-level'],
      ]);
      expect(git.pushes.map(({ remote, token }) => [remote, token])).toStrictEqual([
        ['origin', undefined],
        ['origin', undefined],
      ]);
      expect(repository.reviews).toStrictEqual([]);
    });

    it('reports each teammate step as skipped and each presenter step as a pair', () => {
      repository.tags.set('seed-base', BaseSha);

      scenario().seed();

      expect(statesOf(lines, 'issue:expiry-window')).toStrictEqual(['skipped']);
      expect(statesOf(lines, 'pullRequest:expiry-window')).toStrictEqual(['skipped']);
      expect(statesOf(lines, 'review:extract-stock-level')).toStrictEqual(['skipped']);
      expect(statesOf(lines, 'pullRequest:api-stock-level')).toStrictEqual(['started', 'done']);
    });

    it('stacks the second presenter pull request on the first one’s commit', () => {
      repository.tags.set('seed-base', BaseSha);

      scenario().seed();

      expect(git.commits.map(({ parent, patchPath }) => [patchPath, parent])).toStrictEqual([
        ['/patches/extract-stock-level.patch', BaseSha],
        ['/patches/api-stock-level.patch', 'commit1'.padEnd(40, '0')],
      ]);
    });

    it('authors every teammate item as the teammate when its token is present', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      const result = scenario(peerAccess()).seed();

      expect(result.data).toBe(
        "Seeded 10 issues and 5 pull requests, with the teammate's review comments.",
      );
      expect(repository.issues.filter(({ author }) => author === Peer.login)).toHaveLength(6);
      expect(
        repository.pullRequests
          .filter(({ author }) => author === Peer.login)
          .map(({ headBranch }) => headBranch),
      ).toStrictEqual(['feat/money-minor-units', 'feat/expiry-window', 'feat/money-format-parts']);
      expect(git.pushes.filter(({ token }) => token === 'peer-token-value')).toHaveLength(3);
      expect(git.commits.at(0)?.author).toStrictEqual({
        email: '2+nicksfriend-ai@users.noreply.github.com',
        name: 'nicksfriend-ai',
      });
    });

    it('posts the teammate review comments on the lines their anchors name', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario(peerAccess()).seed();

      expect(repository.reviews).toHaveLength(1);
      expect(repository.reviews.at(0)).toMatchObject({ author: Peer.login });
      expect(
        repository.reviews.at(0)?.comments.map(({ line, path }) => [path, line]),
      ).toStrictEqual([
        ['packages/pantry/src/index.mts', 2],
        ['packages/pantry/src/stock-level.mts', 3],
      ]);
    });

    it('gives every pull request a closing keyword for its own issue', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario(peerAccess()).seed();

      const titles = new Map(repository.issues.map(({ number, title }) => [number, title]));
      for (const { body, headBranch } of repository.pullRequests) {
        const closed = Number(/^Closes #(?<number>\d+) /.exec(body)?.groups?.number);
        expect(titles.has(closed), headBranch).toBe(true);
      }
    });

    it('skips the teammate items where the token belongs to another account', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);

      scenario({ github: repository.clientFor(Presenter), token: 'other' }).seed();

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

      expect(repository.issues.filter(({ author }) => author === Peer.login)).toHaveLength(6);
    });

    it('records what was open before it ran, and refuses to run twice', () => {
      repository.tags.set('seed-base', BaseSha);
      repository.branches.set('feat/someone-else', 'sha');
      repository.addIssue({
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
      ScenarioLock.at(root).write({ ...partial!, incomplete: true });
      lines.length = 0;

      scenario().status();
      const again = scenario().seed();

      expect(lines.find(line => line.kind === 'status')).toMatchObject({ seeded: false });
      expect(again.error?.message).toBe(
        'An earlier seed did not finish. Reset the scenario, then seed again.',
      );
    });

    it('leaves a finished lock with no incomplete marker, and reads a lock written before the marker as seeded', () => {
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
        author: 'someone',
        body: '',
        isPullRequest: false,
        labels: [],
        state: 'open',
        title: 'Already here',
      });
      scenario().seed();
      repository.branches.set('feat/kept', 'sha');
      repository.addIssue({
        author: 'someone',
        body: '',
        isPullRequest: false,
        labels: ['keep'],
        state: 'open',
        title: 'Filed later, kept',
      });
      lines.length = 0;
    };

    it('plans only what the seed made or what came after it, and changes nothing', () => {
      seeded();

      const result = scenario().reset(false);

      expect(result).toStrictEqual({
        data: 'Nothing was changed. Run reset --yes to carry out this plan.',
      });
      expect(lines).toStrictEqual([
        {
          closes: { issues: [2, 3, 4, 5, 6, 7, 8], pullRequests: [9, 10] },
          deletesBranches: ['feat/api-stock-level', 'feat/extract-stock-level', 'feat/kept'],
          discardsCommits: [],
          kind: 'plan',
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
        closes: { pullRequests: [10] },
        deletesBranches: ['feat/api-stock-level', 'feat/kept'],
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
          'Reset: closed 2 pull requests and 7 issues,',
          'deleted 3 branches, and main is at the base.',
        ].join(' '),
      );
      expect(
        repository.issues.filter(({ state }) => state === 'open').map(({ number }) => number),
      ).toStrictEqual([1, 11]);
      expect([...repository.branches.keys()]).toStrictEqual(['main', 'feat/someone-else']);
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

      expect(ci.read()).toStrictEqual({ overrides: {}, pace: 20, runs: {} });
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

    it('refuses where no base is marked', () => {
      const result = scenario().reset(true);

      expect(result.error?.message).toBe('The seed-base tag does not exist. Run mark-base first.');
    });
  });

  describe('peerRespond', () => {
    it('reports the response as skipped without the token', async () => {
      expect.hasAssertions();

      const result = await scenario().peerRespond({ intervalSeconds: 1, timeoutMinutes: 1 });

      expect(result).toStrictEqual({ data: 'Skipped: the token file is missing.' });
      expect(statesOf(lines, 'peer-respond')).toStrictEqual(['skipped']);
    });

    it('pushes the fix and answers each open comment once changes are requested', async () => {
      expect.hasAssertions();

      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);
      scenario(peerAccess()).seed();
      repository.submittedReviews.push({
        author: Presenter.login,
        id: 1,
        state: 'CHANGES_REQUESTED',
        submittedAt: null,
      });
      repository.reviewComments.push(
        {
          author: Presenter.login,
          body: 'This cast hides a real type error.',
          id: 11,
          inReplyTo: null,
          path: 'packages/pantry/src/expiry.mts',
          reviewId: 1,
        },
        {
          author: Presenter.login,
          body: 'Why is this test skipped?',
          id: 12,
          inReplyTo: null,
          path: 'packages/pantry/tests/expiry.test.mts',
          reviewId: 1,
        },
        {
          author: Peer.login,
          body: 'Answered already.',
          id: 13,
          inReplyTo: 12,
          path: 'packages/pantry/tests/expiry.test.mts',
          reviewId: null,
        },
      );

      const result = await scenario(peerAccess()).peerRespond({
        intervalSeconds: 1,
        timeoutMinutes: 1,
      });

      expect(result).toStrictEqual({
        data: 'The teammate pushed the fix and answered 1 review comment.',
      });
      expect(git.commits.at(-1)).toMatchObject({
        message: 'fix(pantry): include the last day of the expiry window',
        patchPath: '/patches/expiry-window-fix.patch',
      });
      expect(git.pushes.at(-1)).toMatchObject({
        branch: 'feat/expiry-window',
        token: 'peer-token-value',
      });
      expect(repository.replies.map(({ author, commentId }) => [author, commentId])).toStrictEqual([
        [Peer.login, 11],
      ]);
      expect(repository.replies.at(0)?.body).toContain('nothing is cast');
    });

    it('fails when no review requests changes before the timeout', async () => {
      expect.hasAssertions();

      repository.tags.set('seed-base', BaseSha);
      repository.collaborators.push(Peer.login);
      scenario(peerAccess()).seed();
      let now = Date.parse('2026-12-10T12:00:00Z');
      const ticking = Scenario.of({
        checkoutRoot: root,
        git,
        github: repository.clientFor(Presenter),
        mainCheckoutRoot: root,
        now: () => new Date(now),
        patchesDirectory: '/patches',
        peer: peerAccess(),
        report: line => {
          lines.push(line);
        },
        repository: { owner: 'presenter', repo: 'fool-demo' },
        tokenPresent: true,
        wait: async milliseconds => {
          now += milliseconds;
          await Promise.resolve();
        },
      });

      const result = await ticking.peerRespond({ intervalSeconds: 30, timeoutMinutes: 1 });

      expect(result.error?.message).toBe('no such review within 1 minutes');
      expect(statesOf(lines, 'wait-review')).toStrictEqual(['started', 'failed']);
    });
  });
});

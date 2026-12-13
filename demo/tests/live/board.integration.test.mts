import { DateTime } from 'luxon';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { RunEventBody } from '../../mission-control/src/events.ts';

import { HttpGitHub } from '../../fake-github/http/server.mts';
import { fakeTokenOf, Presenter, Teammate } from '../../fake-github/paths.mts';
import { failureIn, LiveBoard } from '../../live/github/board.mts';
import { RunSurroundings } from '../../recorder/model/index.mts';
import { FakeFixture } from '../fake-github/fixture.mts';

describe('the board of a live run', () => {
  let board: LiveBoard;
  let fixture: FakeFixture;
  let server: HttpGitHub;

  const changes = async (kind: RunEventBody['kind']): Promise<RunEventBody[]> =>
    (await board.read('2026-12-11T14:00:00.000Z')).changes.filter(change => change.kind === kind);

  beforeAll(async () => {
    fixture = FakeFixture.create();
    server = await HttpGitHub.start(fixture.root, process.env.PATH ?? '');
    board = LiveBoard.of({
      api: server.address,
      repository: 'nickmflorin/fool-demo',
      surroundings: RunSurroundings.starting(DateTime.utc()),
      token: fakeTokenOf(Presenter),
    });
  });

  afterAll(async () => {
    await server.close();
    fixture.remove();
  });

  it('tells a pull request, its review and the reply to it, each once', async () => {
    expect.hasAssertions();
    await board.read('2026-12-11T14:00:00.000Z');
    fixture.commit('fix/one', { 'src/stock.mts': 'export const a = 2;\n' }, 'fix: one');
    const { number } = fixture.github.createPullRequest(Presenter, {
      head: 'fix/one',
      title: 'fix: one',
    });
    await expect(changes('pr.stage')).resolves.toMatchObject([
      { operation: 'open', pullRequest: number, text: `Opened #${String(number)}` },
    ]);
    const review = fixture.github.createReview(Teammate, number, {
      body: '### Inline comments\n\nOne thing to fix.',
      comments: [
        { body: '**medium**\n\nName this for what it holds.', line: 1, path: 'src/stock.mts' },
      ],
      event: 'REQUEST_CHANGES',
    });
    await expect(changes('review.posted')).resolves.toMatchObject([
      {
        comments: [{ file: 'src/stock.mts', line: 1, severity: 'medium' }],
        pullRequest: number,
        reviewer: Teammate,
        summary: 'One thing to fix.',
        verdict: 'REQUEST_CHANGES',
      },
    ]);
    const [comment] = fixture.github
      .read()
      .reviewComments.filter(({ reviewId }) => reviewId === review.id);
    fixture.github.createReviewComment(Presenter, number, {
      body: 'Fixed in 4f2c1ab, it is named for its unit now.',
      inReplyTo: comment.id,
    });
    await expect(changes('thread.replied')).resolves.toMatchObject([
      { by: Presenter, commentId: String(comment.id), outcome: 'fixed', sha: '4f2c1ab' },
    ]);
    await expect(changes('review.posted')).resolves.toStrictEqual([]);
  });

  it('knows an author has answered once they ask for another review', async () => {
    expect.hasAssertions();
    const [{ number }] = fixture.github.read().issues.filter(({ pull }) => pull !== undefined);
    await changes('pr.state');
    expect(board.verdicts.get(number)).toBe('REQUEST_CHANGES');
    expect(board.answered.has(number)).toBe(false);
    await fetch(
      `${server.address}/repos/nickmflorin/fool-demo/pulls/${String(number)}/requested_reviewers`,
      {
        body: JSON.stringify({ reviewers: [Teammate] }),
        headers: { authorization: `token ${fakeTokenOf(Presenter)}` },
        method: 'POST',
      },
    );
    await changes('pr.state');
    expect(board.answered.has(number)).toBe(true);
  });

  it('says what failed in CI, and opens a pull request no second time after a push', async () => {
    expect.hasAssertions();
    fixture.commit('fix/two', { 'src/two.mts': 'export const c = 1;\n' }, 'fix: two');
    const { number } = fixture.github.createPullRequest(Presenter, {
      head: 'fix/two',
      title: 'fix: two',
    });

    const texts = async (): Promise<string[]> =>
      (await changes('pr.stage')).flatMap(change =>
        change.kind === 'pr.stage' && change.pullRequest === number ? [change.text] : [],
      );

    await expect(texts()).resolves.toStrictEqual([`Opened #${String(number)}`]);
    const state = fixture.github.read();
    const { headSha } = fixture.github.view(state, fixture.github.pull(state, number));
    fixture.github.createStatus('github-actions', headSha, {
      context: 'checks',
      // As a terminal prints it, with its colors left in.
      description:
        '^[[96m' +
        'src/two.mts^[[0m:^[[93m13^[[0m:^[[93m14^[[0m - ^[[91merror^[[0m^[[90m TS2322: ^[[0m' +
        "Type 'string' is not… (simulated CI)",
      state: 'failure',
    });
    await expect(texts()).resolves.toStrictEqual(['CI failed: typecheck, two.mts:13, TS2322']);
    fixture.commit('fix/two', { 'src/two.mts': 'export const c = 2;\n' }, 'fix: again');
    await expect(texts()).resolves.toStrictEqual([]);
  });

  it('says what failed in the words of a check that names no line', () => {
    expect(failureIn('1 spec failed: rounds up to a case (simulated CI)')).toBe(
      '1 spec failed: rounds up to a case',
    );
  });

  it('leaves out a pull request that was over before the run opened', async () => {
    expect.hasAssertions();
    fixture.commit('fix/old', { 'src/old.mts': 'export const b = 1;\n' }, 'fix: old');
    const { number } = fixture.github.createPullRequest(Presenter, {
      head: 'fix/old',
      title: 'fix: old',
    });
    fixture.github.createReview(Teammate, number, { body: 'From before.', event: 'COMMENT' });
    fixture.github.updateIssue(Presenter, number, { state: 'closed' });
    const later = LiveBoard.of({
      api: server.address,
      repository: 'nickmflorin/fool-demo',
      surroundings: RunSurroundings.starting(DateTime.utc()),
      token: fakeTokenOf(Presenter),
    });
    const { changes: told } = await later.read('2026-12-11T14:00:00.000Z');
    expect(
      told.flatMap(change => (change.kind === 'review.posted' ? [change.pullRequest] : [])),
    ).not.toContain(number);
  });
});

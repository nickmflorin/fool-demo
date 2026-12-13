import { describe, expect, it } from 'vitest';

import type { ReviewVerdict } from '../../live/notices.mts';
import type { RunEventBody } from '../../mission-control/src/events.ts';
import type { RunGitHubSnapshot } from '../../recorder/model/index.mts';

import { Notices } from '../../live/notices.mts';

type PullRequest = RunGitHubSnapshot['pullRequests'][number];

const Nick = 'nickmflorin';
const Teammate = 'nicksfriend-ai';

const pull = (changes: Partial<PullRequest> = {}): PullRequest => ({
  author: { login: Nick },
  baseRefName: 'main',
  checks: null,
  closingIssuesReferences: { nodes: [] },
  headRefName: 'fix/one',
  isDraft: false,
  mergeable: 'MERGEABLE',
  number: 11,
  reviewDecision: null,
  reviews: { totalCount: 0 },
  reviewThreads: { nodes: [] },
  state: 'OPEN',
  title: 'fix: one',
  ...changes,
});

const reviewed = (verdict: ReviewVerdict): RunEventBody => ({
  findings: [],
  kind: 'review.posted',
  pullRequest: 11,
  reviewer: Teammate,
  verdict,
});

const opened = () => {
  const notices = Notices.of([
    { login: Nick, name: 'Nick' },
    { login: Teammate, name: 'Teammate' },
  ]);

  const after = (
    changes: Partial<PullRequest>,
    verdict?: ReviewVerdict,
    events: RunEventBody[] = [],
    isAnswered = false,
  ): [login: string, note: string][] =>
    notices
      .after({ issues: [], pullRequests: [pull(changes)], viewer: Nick }, events, {
        answered: new Set(isAnswered ? [11] : []),
        verdicts: new Map(verdict === undefined ? [] : [[11, verdict]]),
      })
      .map(({ login, note }) => [login, note]);
  return { after, notices };
};

describe('what a live session is told of GitHub', () => {
  it('tells the author once that the work below a stacked pull request has merged', () => {
    const { notices } = opened();

    const after = (state: PullRequest['state']) =>
      notices
        .after(
          {
            issues: [],
            pullRequests: [
              pull({ state }),
              pull({ baseRefName: 'fix/one', headRefName: 'fix/two', number: 13 }),
            ],
            viewer: Nick,
          },
          [],
          { answered: new Set(), verdicts: new Map() },
        )
        .map(({ note }) => note);

    expect(after('OPEN')).not.toContain('#13 is based on merged work');
    expect(after('MERGED')).toContain('#13 is based on merged work');
    expect(after('MERGED')).not.toContain('#13 is based on merged work');
  });

  it('tells the author that CI failed, once for each time it does', () => {
    const { after } = opened();
    expect(after({ checks: 'PENDING' })).toStrictEqual([]);
    expect(after({ checks: 'FAILURE' })).toStrictEqual([[Nick, 'CI failed on #11']]);
    expect(after({ checks: 'FAILURE' })).toStrictEqual([]);
    expect(after({ checks: 'PENDING' })).toStrictEqual([]);
    expect(after({ checks: 'FAILURE' })).toStrictEqual([[Nick, 'CI failed on #11']]);
  });

  it('tells the developer who asked to review it that a pull request is there', () => {
    const asked = opened();
    asked.notices.heard(Teammate, "pick up issue 7, and review Nick's PR once it's ready");
    expect(asked.after({ isDraft: true })).toStrictEqual([]);
    expect(asked.after({})).toStrictEqual([[Teammate, '#11 is ready for review']]);
    expect(asked.after({})).toStrictEqual([]);
    expect(opened().after({})).toStrictEqual([]);
  });

  it('takes a review to its author, and the answer back to the reviewer', () => {
    const { after, notices } = opened();
    notices.heard(Teammate, "review Nick's PR once it's ready");
    after({});
    expect(
      after({ reviewThreads: { nodes: [{ isResolved: false }] } }, 'REQUEST_CHANGES', [
        reviewed('REQUEST_CHANGES'),
      ]),
    ).toStrictEqual([[Nick, 'Teammate reviewed #11']]);
    expect(after({}, 'REQUEST_CHANGES', [], true)).toStrictEqual([[Teammate, '#11 is answered']]);
    expect(after({}, 'APPROVE', [reviewed('APPROVE')])).toStrictEqual([]);
  });

  it('says a pull request can be merged once it is approved, green and on main', () => {
    const { after } = opened();
    expect(after({ baseRefName: 'fix/zero', checks: 'SUCCESS' }, 'APPROVE')).toStrictEqual([]);
    expect(after({ checks: 'PENDING' }, 'APPROVE')).toStrictEqual([[Nick, '#11 is on main now']]);
    expect(after({ checks: 'SUCCESS' }, 'APPROVE')).toStrictEqual([[Nick, '#11 can be merged']]);
    expect(after({ state: 'MERGED' }, 'APPROVE')).toStrictEqual([]);
  });

  it('tells the author of a conflict with the base', () => {
    const { after } = opened();
    after({});
    expect(after({ mergeable: 'CONFLICTING' })).toStrictEqual([[Nick, '#11 conflicts']]);
  });
});

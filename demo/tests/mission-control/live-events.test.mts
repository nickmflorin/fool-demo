import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';
import type { BoardState } from '../../mission-control/src/state.ts';

import { numberOf } from '../../mission-control/src/agents-view/links.ts';
import { createBeats } from '../../mission-control/src/export/beats.ts';
import { lookup } from '../../mission-control/src/lookup.ts';
import { foldEntries } from '../../mission-control/src/state.ts';

const Session = 'nick/orchestrator';
const File = 'packages/pantry/src/pantry.mts';

const runOf = (scenario: string): RunEventBody => ({
  agentCap: 24,
  developers: [
    { login: 'nick', name: 'Nick' },
    { login: 'peer', name: 'Teammate' },
  ],
  kind: 'run.started',
  label: 'LIVE RUN',
  product: 'larder',
  runDate: '2026-12-12',
  scenario,
  session: 'live',
  teammate: 'peer',
  you: 'nick',
});

const node = (
  id: string,
  kind: 'agent' | 'session' | 'skill',
  name: string,
  label?: string,
): RunEventBody => ({
  depth: { agent: 1, session: 0, skill: 1 }[kind],
  developer: 'nick',
  id,
  kind: 'node.started',
  name,
  node: kind,
  parent: { agent: Session, session: null, skill: Session }[kind],
  ...(label === undefined ? {} : { label }),
});

const Opening = [
  runOf('live'),
  node(Session, 'session', 'Nick · orchestrator', 'talks to Claude'),
  {
    author: 'nick',
    issue: 97,
    kind: 'issue.state',
    labels: [],
    pullRequest: null,
    state: 'open',
    title: 'An item at its threshold is not flagged',
  },
] as const satisfies readonly RunEventBody[];

const pull = (change: Partial<Extract<RunEvent, { kind: 'pr.state' }>> = {}): RunEventBody => ({
  author: 'nick',
  base: 'main',
  behindBase: 0,
  checks: 'none',
  children: [],
  conflict: '',
  head: 'fix/97',
  isDraft: false,
  isOwn: true,
  issue: 97,
  kind: 'pr.state',
  leftOpen: false,
  merged: false,
  pullRequest: 107,
  review: 'none',
  title: 'fix(pantry): flag an item at its threshold',
  unresolvedThreads: 0,
  ...change,
});

const eventsOf = (bodies: readonly RunEventBody[]): RunEvent[] =>
  bodies.map((body, seq) => ({
    ...body,
    at: new Date(Date.UTC(2026, 11, 12, 10, 0, seq)).toISOString(),
    seq,
    source: 'sessions',
  }));

const after = (...bodies: RunEventBody[]): BoardState => {
  const events = eventsOf(bodies);
  return foldEntries(
    events.map((event, index) => ({ displayAt: index, event, logAt: index })),
    events.length,
  );
};

const writer = (issue: null | number = null): RunEventBody => ({
  agentId: 'w1',
  agentType: 'planned-code-writer',
  description: 'Fix the boundary',
  developer: 'nick',
  issue,
  kind: 'agent.launched',
  model: 'sonnet',
  pullRequest: null,
});

const stagesOf = (state: BoardState): Record<string, string | undefined> =>
  Object.fromEntries(
    Object.entries(lookup(state.pullRequests, 107)?.stages ?? {}).map(([stage, told]) => [
      stage,
      told.status,
    ]),
  );

const stepsOf = (state: BoardState): string[] =>
  state.story.lanes.flatMap(({ flows }) =>
    flows.flatMap(({ steps }) => steps.map(({ mark, text }) => `${mark} ${text}`)),
  );

const Review = node('s1', 'skill', 'pr-self-reviewing', '107 --tests all --no-verify');

const posted = (
  verdict: 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES',
  pullRequest = 107,
): RunEventBody => ({
  comments: [
    {
      body: '[🟠 fix] [likelihood: possible]\n[affects: user]\n\nThe boundary still drifts.',
      excerpt: ['', 'const a = 1;'],
      file: File,
      id: 'c1',
      line: 5,
      severity: 'medium',
    },
  ],
  findings: [{ severity: 'medium', text: '[🟠 fix]' }],
  kind: 'review.posted',
  pullRequest,
  reviewer: 'nick',
  reviewerKind: 'agent',
  summary: '',
  verdict,
});

describe('a live run, completed with what its sessions do not say', () => {
  it('gives a writer the issue its session planned, and keeps the one it was given', () => {
    const plan = node('p1', 'skill', 'issue-planning', '97');
    expect(after(...Opening, plan, writer()).agents.at(0)?.issue).toBe(97);
    expect(after(...Opening, plan, writer(98)).agents.at(0)?.issue).toBe(98);
  });

  it('guesses no issue where the session planned two', () => {
    expect(
      after(
        ...Opening,
        node('p1', 'skill', 'issue-planning', '97'),
        node('p2', 'skill', 'issue-planning', '98'),
        writer(),
      ).agents.at(0)?.issue,
    ).toBeNull();
  });

  it('leaves an engine run as it is told', () => {
    expect(
      stagesOf(after(runOf('conversation'), ...Opening.slice(1), pull(), Review)),
    ).not.toHaveProperty('review');
  });

  it('shows a review under way from its skill, and done once it is posted', () => {
    expect(stagesOf(after(...Opening, pull(), Review))).toHaveProperty('review', 'active');
    expect(stagesOf(after(...Opening, pull(), Review, posted('COMMENT')))).toHaveProperty(
      'review',
      'done',
    );
    expect(stagesOf(after(...Opening, pull(), Review, posted('REQUEST_CHANGES')))).toHaveProperty(
      'review',
      'failed',
    );
  });

  it('shows a review that started before its pull request was read, after the opening', () => {
    const state = after(
      ...Opening,
      node('p1', 'skill', 'issue-planning', '97'),
      writer(),
      Review,
      pull(),
    );
    expect(stagesOf(state)).toHaveProperty('review', 'active');
    expect(stepsOf(state)).toStrictEqual([
      'done Picks up issue #97',
      'done Writes the code',
      'done Opens a pull request',
      'now Reviews its own work',
    ]);
  });

  it('ends a stage with the last skill on it, and not before', () => {
    const first = node('a1', 'skill', 'pr-addressing', '--self 107 --no-verify');
    const second = node('a2', 'skill', 'pr-addressing', '107');
    const ended = (id: string): RunEventBody => ({ id, kind: 'node.ended', state: 'done' });
    expect(stagesOf(after(...Opening, pull(), first, second, ended('a1')))).toHaveProperty(
      'address',
      'active',
    );
    expect(
      stagesOf(after(...Opening, pull(), first, second, ended('a1'), ended('a2'))),
    ).toHaveProperty('address', 'done');
  });

  it('shows what a comment says, without its badges', () => {
    expect(after(...Opening, pull(), posted('COMMENT')).activity.reviewCards.at(0)).toMatchObject({
      summary: null,
      threads: [{ body: 'The boundary still drifts.', excerpt: ['const a = 1;'] }],
    });
  });

  it('leaves out reviews of pull requests that are not on the board', () => {
    const bodies = [...Opening, posted('COMMENT', 60)];
    const state = after(...bodies);
    expect(state.activity.reviewCards).toStrictEqual([]);
    expect(createBeats()(eventsOf(bodies), state)).toStrictEqual([]);
  });

  it('shows a plan given in the conversation', () => {
    expect(
      after(...Opening, {
        developer: 'nick',
        kind: 'chat.message',
        text: '## Plan for #97: flag it\nFiles\n- reorder.mts',
      }).activity.guardrails.plans,
    ).toMatchObject({ nick: { issue: 97, revision: 0 } });
  });
});

const held = (agentId: string, total = 31): RunEventBody => ({
  agentId,
  file: File,
  id: `${agentId}-hold`,
  kind: 'gate.held',
  rules: [{ id: 'code-quality/collections', title: 'Collections' }],
  text: `WRITE GATE: this write is held on ${total} rule(s)`,
});

const released = (agentId: string, cards = 11): RunEventBody => ({
  agentId,
  cards,
  file: File,
  id: `${agentId}-hold`,
  kind: 'gate.released',
  reads: 0,
});

const written = (agentId: string): RunEventBody => ({
  agentId,
  file: File,
  kind: 'code.written',
  lines: 5,
  stage: 'written',
  tool: 'Edit',
});

const refusedCommit = (text: string): RunEventBody => ({
  agentId: Session,
  files: [File],
  findings: 0,
  id: 'commit-1',
  kind: 'commit.run',
  restaged: [],
  sha: null,
  state: 'refused',
  text,
});

describe('a write its session gives up', () => {
  const started = [...Opening, node('w1', 'agent', 'planned-code-writer')];
  const yourTurn: RunEventBody = { developer: 'nick', kind: 'chat.turn', state: 'yours' };

  it('holds nothing once the turn is over, and a file never written is no change', () => {
    const {
      activity: {
        guardrails: { rules, trails },
      },
    } = after(...started, held(Session), yourTurn);
    expect(rules.filter(use => use.released === null)).toStrictEqual([]);
    expect(lookup(trails, Session)?.files).toStrictEqual([]);
  });

  it('goes back to the hold the file got through before', () => {
    const {
      activity: {
        guardrails: { trails },
      },
    } = after(...started, held('w1', 11), released('w1'), written('w1'), held(Session), yourTurn);
    expect(
      lookup(trails, Session)?.files.map(({ hold }) => [hold?.total, hold?.released !== null]),
    ).toStrictEqual([[11, true]]);
  });

  it('lets go of a hold the log ends with no rule met', () => {
    const {
      activity: {
        guardrails: { notes, rules },
      },
    } = after(...started, held(Session), released(Session, 0));
    expect(rules.filter(use => use.released === null)).toStrictEqual([]);
    expect(notes.map(({ text }) => text)).not.toContain('write gate let pantry.mts through');
  });

  it('stays held while the turn goes on', () => {
    expect(
      after(...started, held(Session)).activity.guardrails.rules.map(use => use.released),
    ).toStrictEqual([null]);
  });
});

describe('a commit refused without a finding', () => {
  it('says why, in the words of the hook and on the cue sheet', () => {
    const bodies = [
      ...Opening,
      node('p1', 'skill', 'issue-planning', '97'),
      written(Session),
      refusedCommit('DOC DEBT: 1 file owes its doc block'),
    ];
    const state = after(...bodies);
    expect(lookup(state.activity.guardrails.trails, Session)?.commit).toMatchObject({
      reason: '1 file owes its doc block',
      state: 'refused',
    });
    expect(state.activity.guardrails.notes.map(({ text }) => text)).toContain(
      'commit refused: 1 file owes its doc block',
    );
    expect(createBeats()(eventsOf(bodies), state).at(-1)).toStrictEqual({
      detail: 'Nick #97: DOC DEBT: 1 file owes its doc block',
      kind: 'commit-refused',
    });
  });
});

describe('the number a live label names', () => {
  it.each([
    ['107 --lenses=agents --tests all', 107],
    ['--self 107 --review-id 6317281439', 107],
    ['PR 108, plan expiring-items-Dec122026: state it', 108],
    ['issue 103, one-page plan', 103],
    ['Issue 97: Fix the boundary', 97],
  ])('reads %s', (label, number) => {
    expect(numberOf({ label, name: 'skill' })).toBe(number);
  });
});

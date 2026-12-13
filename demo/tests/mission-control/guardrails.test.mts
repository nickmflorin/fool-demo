import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';
import type { Guardrails } from '../../mission-control/src/guardrails.ts';

import { foldEntries } from '../../mission-control/src/state.ts';

const agentId = 'nick/writer';

const file = 'packages/pantry/src/reorder.mts';

const guardsAfter = (...bodies: RunEventBody[]): Guardrails =>
  foldEntries(
    bodies.map((body, index) => {
      const event: RunEvent = {
        ...body,
        at: new Date(Date.UTC(2026, 11, 12, 10, 0, index)).toISOString(),
        seq: index,
        source: 'sessions',
      };
      return { displayAt: index, event, logAt: index };
    }),
    bodies.length,
  ).activity.guardrails;

const written: RunEventBody = {
  added: 6,
  agentId,
  excerpt: ['+export const reorder = 1;'],
  file,
  kind: 'code.written',
  lines: 8,
  removed: 2,
  stage: 'written',
  tool: 'Edit',
};

const commit = (
  state: 'committed' | 'refused' | 'restaged' | 'started',
  restaged: string[] = [],
): RunEventBody => ({
  agentId,
  files: [file],
  findings: 0,
  id: 'commit-1',
  kind: 'commit.run',
  restaged,
  sha: { committed: '312d31c0', refused: null, restaged: null, started: null }[state],
  state,
});

const owed = (now: number): RunEventBody => ({
  agentId,
  developer: 'nick',
  files: 1,
  kind: 'owed.changed',
  now,
  what: 'doc-blocks',
});

describe('the guardrails of a change', () => {
  it('keep a write’s changed lines and its counts', () => {
    expect(guardsAfter(written).trails[agentId].files).toMatchObject([
      { excerpt: ['+export const reorder = 1;'], file, written: { added: 6, removed: 2 } },
    ]);
  });

  it('keep what the commit re-staged once it lands', () => {
    const { trails } = guardsAfter(
      written,
      commit('started'),
      commit('restaged', [file]),
      commit('committed'),
    );
    expect(trails[agentId]).toMatchObject({
      commit: { restaged: [file], state: 'committed' },
      sha: '312d31c0',
    });
  });

  it('begin the next change at the first write after a commit landed', () => {
    const { trails } = guardsAfter(written, commit('committed'), {
      ...written,
      file: 'packages/pantry/src/expiry.mts',
    });
    expect(trails[agentId]).toMatchObject({
      commit: null,
      files: [{ file: 'packages/pantry/src/expiry.mts' }],
      sha: null,
    });
  });

  it('drop a verdict of the judge once the file is written again', () => {
    const judged: RunEventBody = {
      agentId,
      file,
      findings: [],
      id: 'judge-1',
      kind: 'judge.run',
      rules: 12,
      stage: 'after-write',
      state: 'passed',
    };
    expect(guardsAfter(written, judged).trails[agentId].files[0].judge?.state).toBe('passed');
    expect(guardsAfter(written, judged, written).trails[agentId].files[0].judge).toBeNull();
  });
});

describe('a write held at the gate', () => {
  it('counts the rules the gate does where the log lists fewer', () => {
    const held: RunEventBody = {
      agentId,
      file,
      id: 'hold-1',
      kind: 'gate.held',
      rules: [{ id: 'code-quality/error-handling/custom-errors', title: 'Custom Errors' }],
      text: `WRITE GATE: this write to ${file} is held on 3 rule(s) whose cards follow.`,
    };
    expect(guardsAfter(held).trails[agentId].files[0].hold?.total).toBe(3);
  });
});

describe('rules that attach to a write without holding it', () => {
  it.each([
    { count: '3 rules', rules: [], text: 'WRITE SCOPE: 3 further rule(s) attach to this write.' },
    {
      count: '1 rule',
      rules: [{ id: 'code-quality/error-handling/custom-errors', title: 'Custom Errors' }],
      text: 'WRITE ADVISORY: 1 rule(s) to follow.',
    },
  ])('are noted as $count, and leave the file unheld', ({ count, rules, text }) => {
    const { notes, trails } = guardsAfter(written, {
      agentId,
      file,
      id: 'advice-1',
      kind: 'gate.advised',
      rules,
      text,
    });
    expect(notes[0].text).toBe(`write gate advises ${count} on reorder.mts`);
    expect(trails[agentId].files[0].hold).toBeNull();
  });

  it('join the line of the write they came with, every notice of them', () => {
    const advised = (count: number): RunEventBody => ({
      agentId,
      file,
      id: `advice-${count}`,
      kind: 'gate.advised',
      rules: [],
      text: `WRITE SCOPE: ${count} further rule(s) attach on write`,
    });

    const held: RunEventBody = {
      agentId,
      file,
      id: 'hold-1',
      kind: 'gate.held',
      rules: [{ id: 'code-quality/error-handling/custom-errors', title: 'Custom Errors' }],
    };
    expect(guardsAfter(held, advised(3), advised(1)).notes.map(({ text }) => text)).toStrictEqual([
      'write gate held reorder.mts on 1 rule, 4 advised',
    ]);
  });
});

describe('what a developer owes', () => {
  it('keeps the most there was after it drains to nothing', () => {
    expect(guardsAfter(owed(1), owed(3), owed(1), owed(0)).owed.nick['doc-blocks']).toMatchObject({
      now: 0,
      peak: 3,
    });
  });

  it('counts from nothing again for the next change', () => {
    expect(guardsAfter(owed(3), owed(0), owed(1)).owed.nick['doc-blocks']).toMatchObject({
      now: 1,
      peak: 1,
    });
  });
});

describe('the notes of what just happened', () => {
  it('come newest first', () => {
    const {
      notes: [first, second],
    } = guardsAfter(written, commit('started'));
    expect(first.text).toContain('commit began');
    expect(second.text).toBe('wrote reorder.mts');
  });
});

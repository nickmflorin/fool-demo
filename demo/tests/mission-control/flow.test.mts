import { describe, expect, it } from 'vitest';

import type { RunEvent, RunEventBody } from '../../mission-control/src/events.ts';
import type { SkillVisit } from '../../mission-control/src/flow.ts';

import { skillVisits } from '../../mission-control/src/flow.ts';
import { foldEntries } from '../../mission-control/src/state.ts';

const started = (
  id: string,
  parent: null | string,
  node: 'agent' | 'session' | 'skill',
  name: string,
  label = '',
): RunEventBody => ({
  depth: id.split('/').length - 1,
  developer: 'nick',
  id,
  kind: 'node.started',
  label,
  name,
  node,
  parent,
});

const step = (id: string, text: string): RunEventBody => ({
  id,
  kind: 'node.step',
  state: 'done',
  step: 'note',
  text,
});

const ended = (id: string): RunEventBody => ({ id, kind: 'node.ended', state: 'done' });

const session = 'nick/issue-1';

const Planned: readonly RunEventBody[] = [
  started('nick', null, 'session', 'Nick · orchestrator'),
  started('nick/plan', 'nick', 'skill', 'issue-planning', '#1 Low-stock boundary'),
  ended('nick/plan'),
  started(session, 'nick', 'session', '#1 Low-stock boundary'),
  step(session, 'plan approved: starts the writers'),
  started(`${session}/code`, session, 'agent', 'planned-code-writer', '#1 reorder.mts'),
  started(`${session}/tests`, session, 'agent', 'test-writer', '#1 reorder.test.mts'),
];

const visitsAfter = (...bodies: RunEventBody[]): SkillVisit[] =>
  skillVisits(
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
    ),
    bodies.length,
  );

describe('the stages a piece of work passes through', () => {
  it('begin with the plan, then the writing with every agent by name', () => {
    const visits = visitsAfter(...Planned);
    expect(visits.map(({ from, label, skill }) => ({ from, label, skill }))).toStrictEqual([
      { from: null, label: '#1', skill: 'issue-planning' },
      { from: 'issue-planning', label: '#1', skill: 'implementation' },
    ]);
    expect(visits.at(1)?.agents.map(({ name }) => name)).toStrictEqual([
      'planned-code-writer',
      'test-writer',
    ]);
  });

  it('end the writing at the push, and keep who wrote', () => {
    const writing = visitsAfter(
      ...Planned,
      started(`${session}/sweep`, session, 'skill', 'ai-sweeping-doc-debt'),
      started(`${session}/prose`, `${session}/sweep`, 'agent', 'prose-writer'),
      step(session, 'pushed 312d31c: feat/1-low-stock'),
    ).find(({ skill }) => skill === 'implementation');
    expect(writing).toMatchObject({ agents: [], ended: 9 });
    expect(writing?.launched.map(({ name }) => name)).toContain('prose-writer');
  });

  it('count a plan changed on its pull request with the writing of the plan', () => {
    const visits = visitsAfter(
      started('nick', null, 'session', 'Nick · orchestrator'),
      started(session, 'nick', 'session', '#1 Low-stock boundary'),
      started(`${session}/plan`, session, 'skill', 'docs-writing-plan', '#1 Low-stock boundary'),
      started(`${session}/revise`, session, 'skill', 'docs-revising-plan', '#1 reorder'),
    );
    expect(visits.map(({ skill }) => skill)).toStrictEqual([
      'docs-writing-plan',
      'docs-writing-plan',
    ]);
  });
});

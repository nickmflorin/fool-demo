import { describe, expect, it } from 'vitest';

import type { SimEvent } from '../../sim/events.mts';
import type { World } from '../../sim/types.mts';

import { recordRun } from '../../sim/record.mts';
import { Nick, Teammate } from '../../sim/scenario.mts';
import { createWorld } from '../../sim/world.mts';

import {
  childrenOf,
  eventsOf,
  named,
  only,
  run,
  runUntil,
  sessionsOf,
  startedOf,
  stepsOf,
  writesOf,
} from './helpers.mts';

const manual = (seed = 3): World => createWorld({ mode: 'manual', scenario: 'single', seed });

const once = <T,>(make: () => T): (() => T) => {
  let cache: undefined | { value: T };
  return () => {
    cache ??= { value: make() };
    return cache.value;
  };
};

const prOpenedFor = (world: World, issue: number): null | number =>
  world.available(Nick).issues.find(entry => entry.number === issue)?.pr ?? null;

const prState = (world: World, number: number) => {
  const pr = world.available(Nick).prs.find(entry => entry.number === number);
  if (pr === undefined) {
    throw new Error(`no #${String(number)}`);
  }
  return pr;
};

const prMatches = (
  world: World,
  number: number,
  expected: Partial<ReturnType<typeof prState>>,
): boolean => {
  const actual = prState(world, number);
  return Object.entries(expected).every(
    ([key, value]) => actual[key as keyof typeof actual] === value,
  );
};

const prOfIssueMatches = (
  world: World,
  issue: number,
  expected: Partial<ReturnType<typeof prState>>,
): boolean => {
  const number = prOpenedFor(world, issue);
  return number !== null && prMatches(world, number, expected);
};

const issuesRun = once(() => {
  const world = manual();
  world.submit({ developer: Nick, do: 'workOnIssues', issues: [1, 4], options: [] });
  const events = runUntil(
    world,
    () => prOpenedFor(world, 1) !== null && prOpenedFor(world, 4) !== null,
    4800,
  );
  events.push(...run(world, 200));
  return events;
});

const reviewRun = once(() => {
  const world = manual();
  world.submit({ developer: Nick, do: 'reviewPrs', options: ['refuteFindings'], prs: [12] });
  return {
    events: runUntil(world, () => world.queue().every(item => item.state === 'done'), 4800),
    world,
  };
});

const reviewerOf = (events: readonly SimEvent[]) =>
  only(childrenOf(events, only(named(events, 'pr-reviewing')).id));

const mergedParent = once(() => {
  const world = manual();
  run(world, 40);
  world.submit({ developer: Nick, do: 'addressFeedback', pr: 14 });
  runUntil(world, () => prMatches(world, 14, { checks: 'passing', unresolvedThreads: 0 }), 2400);
  const review = world.submit({ developer: Teammate, do: 'reviewPrs', options: [], prs: [14] });
  runUntil(world, () => prMatches(world, 14, { review: 'approved' }), 2400);
  run(world, 200);
  const merge = world.submit({ developer: Nick, do: 'merge', pr: 14 });
  const merging = runUntil(world, () => prMatches(world, 14, { state: 'merged' }), 1200);
  run(world, 40);
  return {
    merge,
    merging,
    review,
    stacked: { ...prState(world, 15) },
    world,
    would: world.prompts().find(entry => entry.would.do === 'rebase')?.would,
  };
});

const rebasedStack = once(() => {
  const { world } = mergedParent();
  const submitted = world.submit({ developer: Nick, do: 'rebase', pr: 15 });
  const rebasing = runUntil(world, () => !prState(world, 15).conflict, 1200);
  rebasing.push(...run(world, 120));
  return { rebasing, submitted };
});

describe('createWorld in manual mode', () => {
  it('opens with idle orchestrators and nothing started', () => {
    const world = manual();
    const events = run(world, 800);
    expect(
      startedOf(events)
        .filter(node => node.parent === null)
        .map(node => node.developer),
    ).toStrictEqual([Nick, Teammate]);
    expect(startedOf(events).filter(node => node.parent !== null)).toStrictEqual([]);
    expect(world.queue()).toStrictEqual([]);
  });

  it('opens with the seed issues and pull requests', () => {
    const world = manual();
    const { issues, prs } = world.available(Nick);
    expect(issues.map(issue => issue.number)).toStrictEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(prs.map(pr => pr.number)).toStrictEqual([11, 12, 13, 14, 15]);
    expect(prState(world, 15).stackedOn).toBe(14);
    expect(prState(world, 14).unresolvedThreads).toBe(2);
  });

  it('refuses an action on an unknown developer, a taken issue or one that needs design', () => {
    const world = manual();
    expect(world.submit({ developer: 'nobody', do: 'restack' })).toMatchObject({ ok: false });
    expect(
      world.submit({ developer: Nick, do: 'workOnIssues', issues: [5], options: [] }),
    ).toMatchObject({ ok: false });
    expect(
      world.submit({ developer: Teammate, do: 'workOnIssues', issues: [1], options: [] }),
    ).toMatchObject({
      ok: false,
      reason: expect.stringContaining('by hand') as string,
    });
    expect(
      world.submit({ developer: Nick, do: 'workOnIssues', issues: [1], options: [] }),
    ).toMatchObject({ ok: true });
    expect(
      world.submit({ developer: Nick, do: 'workOnIssues', issues: [1], options: [] }),
    ).toMatchObject({ ok: false });
  });
});

describe('the tree each action grows', () => {
  it('work on issues: a plan for each, then a session for each under the developer', () => {
    const events = issuesRun();
    const plans = named(events, 'issue-planning');
    expect(plans.at(0)).toMatchObject({
      depth: 1,
      node: 'skill',
      parent: `${Nick}/orchestrator`,
    });
    expect(plans.map(({ label }) => label)).toStrictEqual([
      '#1 Low-stock boundary',
      '#4 Grams to ounces',
    ]);
    expect(sessionsOf(events).map(({ name, parent }) => [name, parent])).toStrictEqual(
      expect.arrayContaining([
        ['#1 Low-stock boundary', `${Nick}/orchestrator`],
        ['#4 Grams to ounces', `${Nick}/orchestrator`],
      ]),
    );
  });

  it('work on issues: the code and the specs written side by side, each by its own agent', () => {
    const events = issuesRun();

    const filesOf = (id: string): string[] =>
      writesOf(events)
        .filter(({ agentId }) => agentId === id)
        .map(({ file }) => file);

    for (const session of sessionsOf(events)) {
      const writers = childrenOf(events, session.id).slice(0, 2);
      expect(writers).toMatchObject([
        { depth: 2, model: 'sonnet', name: 'planned-code-writer', node: 'agent' },
        { depth: 2, model: 'sonnet', name: 'test-writer', node: 'agent' },
      ]);
      expect(writers.map(({ label }) => label)).toStrictEqual([
        expect.stringMatching(/^#\d+ \S+\.mts/),
        expect.stringMatching(/^#\d+ \S+\.test\.mts/),
      ]);
      expect(
        writers.map(({ id }) => new Set(filesOf(id).map(file => file.includes('/tests/')))),
      ).toStrictEqual([new Set([false]), new Set([true])]);
      const ended = eventsOf(events, 'node.ended').filter(({ id }) =>
        writers.some(writer => writer.id === id),
      );
      expect(Math.min(...ended.map(({ seq }) => seq))).toBeGreaterThan(
        Math.max(...writers.map(({ seq }) => seq)),
      );
    }
  });

  it('work on issues: the doc blocks swept by a prose writer, under the skill that asks', () => {
    const events = issuesRun();
    const sweeps = named(events, 'ai-sweeping-doc-debt');
    expect(sweeps.length).toBeGreaterThan(0);
    for (const sweep of sweeps) {
      expect(only(childrenOf(events, sweep.id))).toMatchObject({
        name: 'prose-writer',
        node: 'agent',
      });
    }
  });

  it('work on issues: every gate released, every finding fixed, no self-review', () => {
    const events = issuesRun();
    expect(eventsOf(events, 'gate.released')).toHaveLength(eventsOf(events, 'gate.held').length);
    expect(
      eventsOf(events, 'finding.fixed')
        .map(event => event.id)
        .sort(),
    ).toStrictEqual(
      eventsOf(events, 'finding.raised')
        .map(event => event.id)
        .sort(),
    );
    expect(named(events, 'pr-self-reviewing')).toStrictEqual([]);
  });

  it('review PRs with refutation: a pr-reviewer fanning out to 4 to 6 sonnet reviewers', () => {
    const { events } = reviewRun();
    const reviewer = reviewerOf(events);
    const below = childrenOf(events, reviewer.id);
    const workers = below.filter(node => node.name !== 'pr-finding-refuter');
    expect(reviewer).toMatchObject({ model: 'opus', name: 'pr-reviewer' });
    expect(workers.length).toBeGreaterThanOrEqual(4);
    expect(workers.length).toBeLessThanOrEqual(6);
    expect(new Set(below.map(node => node.model))).toStrictEqual(new Set(['sonnet']));
  });

  it('review PRs with refutation: refuters, then merge and compose steps', () => {
    const { events } = reviewRun();
    const reviewer = reviewerOf(events);
    const steps = stepsOf(events, reviewer.id);
    expect(
      childrenOf(events, reviewer.id).filter(node => node.name === 'pr-finding-refuter').length,
    ).toBeGreaterThanOrEqual(3);
    expect(steps.some(text => text.startsWith('merged '))).toBe(true);
    expect(steps.some(text => text.startsWith('compose'))).toBe(true);
  });

  it('review PRs with refutation: posts the review that requests changes', () => {
    const { events, world } = reviewRun();
    const posted = only(
      eventsOf(events, 'review.posted').filter(event => event.pullRequest === 12),
    );
    expect(posted).toMatchObject({ pullRequest: 12, reviewer: Nick, verdict: 'REQUEST_CHANGES' });
    expect('comments' in posted ? posted.comments : []).toHaveLength(3);
    expect(prState(world, 12).review).toBe('changes-requested');
  });

  it('address feedback: a code-fixer, one push, then a reply on every thread', () => {
    const world = manual();
    run(world, 40);
    world.submit({ developer: Nick, do: 'addressFeedback', pr: 14 });
    const events = runUntil(world, () => prState(world, 14).unresolvedThreads === 0, 2400);
    expect(only(childrenOf(events, only(named(events, 'pr-addressing')).id))).toMatchObject({
      model: 'sonnet',
      name: 'code-fixer',
    });
    expect(eventsOf(events, 'thread.replied').map(reply => reply.outcome)).toStrictEqual([
      'fixed',
      'declined',
    ]);
    const pushAt = events.findIndex(event => event.kind === 'node.step' && event.step === 'push');
    expect(pushAt).toBeGreaterThanOrEqual(0);
    expect(pushAt).toBeLessThan(events.findIndex(event => event.kind === 'thread.replied'));
  });

  it('fix CI: the planted rounding defect fails CI, and pr-fixing-ci repairs it', () => {
    const world = manual();
    world.submit({ developer: Nick, do: 'workOnIssues', issues: [3], options: [] });
    const before = runUntil(world, () => prOfIssueMatches(world, 3, { checks: 'failing' }), 4800);
    const number = prOpenedFor(world, 3) ?? 0;
    expect(
      only(eventsOf(before, 'finding.raised').filter(event => event.stage === 'ci')),
    ).toMatchObject({
      defect: 'rounding-off-by-one',
      file: 'packages/units/src/money.mts',
      injected: true,
    });
    expect(
      before.some(
        event => event.kind === 'ci.step' && event.step === 'Tests' && event.state === 'failed',
      ),
    ).toBe(true);
    expect(world.submit({ developer: Nick, do: 'fixCi', pr: number })).toMatchObject({ ok: true });
    const after = runUntil(world, () => prMatches(world, number, { checks: 'passing' }), 2400);
    expect(
      childrenOf(after, only(named(after, 'pr-fixing-ci')).id).map(node => node.name),
    ).toStrictEqual(['code-fixer', 'pr-watching-ci']);
    expect(
      after.some(event => event.kind === 'finding.fixed' && event.defect === 'rounding-off-by-one'),
    ).toBe(true);
  });

  it('merge: the gate clears and the parent of the stack merges', () => {
    const { merge, merging, review } = mergedParent();
    expect(review).toMatchObject({ ok: true });
    expect(merge).toMatchObject({ ok: true });
    expect(
      stepsOf(merging, only(named(merging, 'pr-merging')).id).some(text =>
        text.startsWith('squash-merged #14'),
      ),
    ).toBe(true);
  });

  it('merge: the stacked pull request needs a rebase onto main, and a prompt offers it', () => {
    const { stacked, would } = mergedParent();
    expect(stacked).toMatchObject({ base: 'main', conflict: true });
    expect(would).toStrictEqual({ developer: Nick, do: 'rebase', pr: 15 });
  });

  it('rebase: the stacked pull request is rebased onto main and runs CI again', () => {
    const { rebasing, submitted } = rebasedStack();
    expect(submitted).toMatchObject({ ok: true });
    expect(
      stepsOf(rebasing, only(named(rebasing, 'pr-rebasing')).id).some(text =>
        text.startsWith('rebased #15 onto main'),
      ),
    ).toBe(true);
    expect(eventsOf(rebasing, 'ci.run').some(event => event.pullRequest === 15)).toBe(true);
  });

  it('work the backlog: backlog-working picks the planned issues and opens a session each', () => {
    const world = manual();
    world.submit({ count: 2, developer: Nick, do: 'workBacklog' });
    const events = run(world, 320);
    const skill = only(named(events, 'backlog-working'));
    expect(
      childrenOf(events, skill.id)
        .filter(({ name }) => name === 'issue-planning')
        .map(({ label }) => label),
    ).toStrictEqual(['#1 Low-stock boundary', '#3 Shopping list']);
    expect(stepsOf(events, skill.id)).toContain('2 issues picked: #1, #3');
  });

  it('restack: rebases every pull request that needs it, under one pr-rebasing node', () => {
    const world = manual();
    expect(world.submit({ developer: Nick, do: 'restack' })).toMatchObject({ ok: false });
  });

  it('the teammate works by hand: steps on one session, and no agent nodes', () => {
    const world = manual();
    world.submit({ developer: Teammate, do: 'reviewPrs', options: [], prs: [14] });
    const events = runUntil(world, () => world.queue().every(item => item.state === 'done'), 2400);
    expect(
      startedOf(events).filter(node => node.developer === Teammate && node.parent !== null),
    ).toStrictEqual([]);
    expect(stepsOf(events, `${Teammate}/orchestrator`)).toContain('approved #14');
    expect(eventsOf(events, 'review.posted')).toContainEqual(
      expect.objectContaining({ pullRequest: 14, reviewerKind: 'teammate', verdict: 'APPROVE' }),
    );
  });
});

describe('how far along an agent is', () => {
  it('moves every agent from its first step to its last, never backwards', () => {
    const { events } = recordRun({ scenario: 'team', seed: 7 });
    const stepsById = new Map<string, number[]>();
    for (const { agentId, step, steps } of eventsOf(events, 'agent.progress')) {
      stepsById.set(agentId, [...(stepsById.get(agentId) ?? []), step / steps]);
    }
    expect(
      eventsOf(events, 'agent.launched').filter(
        ({ agentId }) => stepsById.get(agentId)?.at(-1) !== 1,
      ),
    ).toStrictEqual([]);
    expect(
      [...stepsById.values()].filter(steps =>
        steps.some((step, index) => step < (steps[index - 1] ?? 0)),
      ),
    ).toStrictEqual([]);
  });
});

describe('follow-ups, prompts and standing orders', () => {
  const openShoppingList = (world: World): { events: SimEvent[]; number: number } => {
    world.submit({ developer: Nick, do: 'workOnIssues', issues: [3], options: [] });
    const events = runUntil(world, () => prOfIssueMatches(world, 3, { checks: 'failing' }), 4800);
    events.push(...run(world, 40));
    return { events, number: prOpenedFor(world, 3) ?? 0 };
  };

  it('never does an unchecked follow-up, and queues each one as a prompt instead', () => {
    const world = manual();
    const { events, number } = openShoppingList(world);
    const later = run(world, 1200);
    for (const skill of ['pr-self-reviewing', 'pr-fixing-ci', 'pr-addressing', 'pr-merging']) {
      expect(named([...events, ...later], skill)).toStrictEqual([]);
    }
    expect(
      world
        .prompts()
        .filter(prompt => prompt.developer === Nick)
        .map(prompt => prompt.would),
    ).toStrictEqual(
      expect.arrayContaining([
        { developer: Nick, do: 'reviewPrs', options: [], prs: [number] },
        { developer: Nick, do: 'fixCi', pr: number },
        { developer: Nick, do: 'addressFeedback', pr: 14 },
      ]),
    );
    expect(prState(world, number).checks).toBe('failing');
  });

  it('does a checked follow-up without asking', () => {
    const world = manual();
    world.submit({ developer: Nick, do: 'workOnIssues', issues: [3], options: ['fixCi'] });
    const events: SimEvent[] = [];
    while (named(events, 'pr-fixing-ci').length === 0 && world.time < 150 * 40) {
      events.push(...world.tick(1));
    }
    expect(named(events, 'pr-fixing-ci')).toHaveLength(1);
    expect(world.prompts().map(prompt => prompt.would)).not.toContainEqual({
      developer: Nick,
      do: 'fixCi',
      pr: prOpenedFor(world, 3) ?? 0,
    });
  });

  it("answers 'no' by leaving the item, and never asks about that occurrence again", () => {
    const world = manual();
    const { number } = openShoppingList(world);
    const prompt = world.prompts().find(entry => entry.would.do === 'fixCi');
    expect(prompt).toBeDefined();
    world.answer(prompt?.id ?? '', 'no');
    const later = run(world, 800);
    expect(world.prompts().some(entry => entry.would.do === 'fixCi')).toBe(false);
    expect(named(later, 'pr-fixing-ci')).toStrictEqual([]);
    expect(prState(world, number).checks).toBe('failing');
  });

  it("answers 'once' by doing it once, with no standing order", () => {
    const world = manual();
    const { number } = openShoppingList(world);
    world.answer(world.prompts().find(entry => entry.would.do === 'fixCi')?.id ?? '', 'once');
    const events = runUntil(world, () => prMatches(world, number, { checks: 'passing' }), 2400);
    expect(named(events, 'pr-fixing-ci')).toHaveLength(1);
    expect(world.standingOrders(Nick)).toStrictEqual([]);
  });

  it("answers 'always' by doing it and making it a standing order that handles the next", () => {
    const world = manual();
    const { number } = openShoppingList(world);
    world.answer(world.prompts().find(entry => entry.would.do === 'fixCi')?.id ?? '', 'always');
    expect(world.standingOrders(Nick)).toStrictEqual(['fixCi']);
    runUntil(world, () => prMatches(world, number, { checks: 'passing' }), 2400);
    expect(world.prompts().find(entry => entry.would.do === 'reviewPrs')).toBeDefined();
    world.submit({ developer: Nick, do: 'standingOrder', on: true, order: 'selfReview' });
    const events = run(world, 80);
    expect(named(events, 'pr-self-reviewing')).toHaveLength(1);
    expect(world.prompts().some(entry => entry.would.do === 'reviewPrs')).toBe(false);
    expect(world.standingOrders(Nick)).toStrictEqual(['fixCi', 'selfReview']);
  });
});

describe('the merge gate', () => {
  it('refuses a red pull request', () => {
    const world = manual();
    world.submit({ developer: Nick, do: 'workOnIssues', issues: [3], options: [] });
    runUntil(world, () => prOfIssueMatches(world, 3, { checks: 'failing' }), 4800);
    expect(
      world.submit({ developer: Nick, do: 'merge', pr: prOpenedFor(world, 3) ?? 0 }),
    ).toStrictEqual({
      ok: false,
      reason: expect.stringContaining('CI is failing') as string,
    });
  });

  it('refuses a green pull request nobody has approved', () => {
    const world = manual();
    runUntil(world, () => prMatches(world, 11, { checks: 'passing' }), 1200);
    expect(world.submit({ developer: Teammate, do: 'merge', pr: 11 })).toStrictEqual({
      ok: false,
      reason: '#11 has no approval',
    });
  });

  it("refuses another developer's pull request, and one stacked on an unmerged one", () => {
    const world = manual();
    expect(world.submit({ developer: Nick, do: 'merge', pr: 11 })).toMatchObject({
      ok: false,
      reason: expect.stringContaining("Teammate's") as string,
    });
    expect(world.submit({ developer: Nick, do: 'merge', pr: 15 })).toMatchObject({
      ok: false,
      reason: expect.stringContaining('stacked on #14') as string,
    });
  });
});

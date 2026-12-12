import { describe, expect, it } from 'vitest';

import type { SimEvent } from '../../sim/events.mts';
import type { SayAction, World } from '../../sim/types.mts';

import { readPrompt } from '../../sim/phrases.mts';
import { createWorld } from '../../sim/world.mts';

import { eventsOf, named, run, runUntil } from './helpers.mts';

const Minute = 60;

const conversation = (): World =>
  createWorld({ mode: 'manual', scenario: 'conversation', seed: 7 });

const work = (
  issues: number[],
  options: Extract<SayAction, { kind: 'work-on-issues' }>['options'] = {},
): SayAction => ({ issues, kind: 'work-on-issues', options });

const messagesOf = (events: readonly SimEvent[], developer: string): string[] =>
  events.flatMap(event =>
    event.kind === 'chat.message' && event.developer === developer ? [event.text] : [],
  );

const questionOf = (world: World, words: string) =>
  world.prompts().find(prompt => prompt.text.includes(words));

const asked = (world: World, words: string): { events: SimEvent[]; id: string } => {
  const events = runUntil(world, () => questionOf(world, words) !== undefined, 60 * Minute);
  return { events, id: questionOf(world, words)?.id ?? '' };
};

describe('who is in a conversation', () => {
  it('starts with a board and no developers, and runs nothing until one speaks', () => {
    const world = conversation();
    const events = run(world, 30 * Minute);
    expect(world.developers).toStrictEqual([]);
    expect(eventsOf(events, 'ci.run')).toStrictEqual([]);
    expect(eventsOf(events, 'agent.launched')).toStrictEqual([]);
    expect(world.finished).toBe(false);
  });

  it('announces a developer by the name given, and refuses the same name twice', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Nick');
    expect(eventsOf(world.tick(1), 'developer.joined')).toMatchObject([
      { developer: 'nickmflorin', name: 'Nick' },
    ]);
    expect(id).toBe('nickmflorin');
    expect(() => world.addDeveloper('nick')).toThrow('already in the conversation');
  });

  it('keeps a developer whose work is under way, and lets an idle one leave and return', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Maya');
    world.say(id, 'go', [work([4])]);
    run(world, 10);
    expect(world.removeDeveloper(id)).toMatchObject({ ok: false });
    const { id: idle } = world.addDeveloper('Jonas');
    expect(world.removeDeveloper(idle)).toStrictEqual({ ok: true });
    world.addDeveloper('Jonas');
    expect(world.developers.map(({ name }) => name)).toStrictEqual(['Maya', 'Jonas']);
  });
});

describe('a plan to approve', () => {
  it('writes no code until the plan is approved', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Nick');
    world.say(id, 'plan it', [work([3], { planFirst: true })]);
    const plan = asked(world, 'Approve the plan');
    const waiting = run(world, 20 * Minute);
    expect(eventsOf([...plan.events, ...waiting], 'code.written')).toStrictEqual([]);
    expect(eventsOf(plan.events, 'chat.question')).toMatchObject([
      { choices: ['y', 'n'], id: plan.id },
    ]);
    world.answer(plan.id, 'once');
    expect(eventsOf(run(world, 10 * Minute), 'code.written')).not.toStrictEqual([]);
  });

  it('revises the plan with a typed change and asks again', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Nick');
    world.say(id, 'plan it', [work([3], { planFirst: true })]);
    const first = asked(world, 'Approve the plan');
    world.answer(first.id, 'no', 'keep cents whole');
    const second = asked(world, 'Approve the plan');
    expect(second.id).not.toBe(first.id);
    expect(messagesOf(second.events, id).at(-1)).toContain('keep cents whole');
  });

  it('frees the issue when the plan is turned down', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Nick');
    world.say(id, 'plan it', [work([3], { planFirst: true })]);
    world.answer(asked(world, 'Approve the plan').id, 'no');
    run(world, 5);
    expect(world.available(id).issues.find(({ number }) => number === 3)?.owner).toBeNull();
    expect(world.removeDeveloper(id)).toStrictEqual({ ok: true });
  });
});

describe('what a developer asks for', () => {
  it('stacks the second pull request on the first, and opens a draft as one', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Jonas');
    world.say(id, 'stack them', [work([1, 2], { draft: true, stack: true })]);
    const events = run(world, 45 * Minute);
    const own = world.available(id).prs.filter(({ author }) => author === id);
    expect(own.map(({ base, stackedOn }) => [base, stackedOn])).toStrictEqual([
      ['main', null],
      [own[0]?.branch, own[0]?.number],
    ]);
    expect(
      eventsOf(events, 'pr.state').filter(event => event.author === id && !event.isDraft),
    ).toStrictEqual([]);
  });

  it("reviews a colleague's pull request once it is self-reviewed, and again after the fix", () => {
    const world = conversation();
    const jonas = world.addDeveloper('Jonas');
    world.say(jonas.id, 'review hers', [{ author: 'Maya', kind: 'review-when-opened' }]);
    const maya = world.addDeveloper('Maya');
    world.say(maya.id, 'go', [work([4], { addressFeedback: true, selfReview: true })]);
    const reviewers = eventsOf(run(world, 90 * Minute), 'review.posted').map(
      ({ reviewer }) => reviewer,
    );
    expect(reviewers[0]).toBe(maya.id);
    expect(reviewers.slice(1)).toContain(jonas.id);
    expect(world.available(maya.id).prs.find(({ author }) => author === maya.id)?.review).toBe(
      'approved',
    );
  });

  it('says why a request cannot be carried out, and starts nothing', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Nick');
    world.say(id, 'go', [work([5])]);
    world.say(id, 'order me a pizza');
    const events = run(world, Minute);
    expect(messagesOf(events, id)).toStrictEqual([
      expect.stringContaining('#5 is not a ready issue'),
      expect.stringContaining("I can't simulate that"),
    ]);
    expect(eventsOf(events, 'agent.launched')).toStrictEqual([]);
  });
});

describe("Claude's side of a conversation", () => {
  const playedWith = (choice: 'no' | 'once'): { events: SimEvent[]; world: World } => {
    const world = conversation();
    const { id } = world.addDeveloper('Nick');
    world.say(id, 'go', [work([3])]);
    const events: SimEvent[] = [];
    while (world.time < 70 * Minute) {
      events.push(...world.tick(1));
      for (const prompt of world.prompts()) {
        world.answer(prompt.id, choice);
      }
    }
    return { events, world };
  };

  it('ends every skill and agent line it opens', () => {
    const { events } = playedWith('once');
    const states = new Map(eventsOf(events, 'chat.tool').map(({ id, state }) => [id, state]));
    expect(states.size).toBeGreaterThan(5);
    expect([...states.values()].filter(state => state === 'running')).toStrictEqual([]);
  });

  it('gives the agents under an agent no line of their own', () => {
    const { events } = playedWith('once');
    const lines = new Set(eventsOf(events, 'chat.tool').map(({ id }) => id));
    const lenses = named(events, 'pr-lens-reviewer');
    expect(lenses.length).toBeGreaterThan(0);
    expect(lenses.filter(({ id }) => lines.has(id))).toStrictEqual([]);
  });

  it('closes every question it asks, under the id of the prompt', () => {
    for (const choice of ['no', 'once'] as const) {
      const { events } = playedWith(choice);
      expect(eventsOf(events, 'chat.answered').map(({ id }) => id)).toStrictEqual(
        eventsOf(events, 'chat.question').map(({ id }) => id),
      );
    }
  });

  it('drops a question something else settles', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Nick');
    world.say(id, 'go', [work([4])]);
    const question = asked(world, 'Self-review');
    const { pr } = world.available(id).issues.find(({ number }) => number === 4) ?? {};
    world.say(id, 'self review it', [{ kind: 'review-pr', pr: pr ?? 0 }]);
    expect(eventsOf(run(world, Minute), 'chat.answered')).toMatchObject([
      { answer: 'no longer needed', id: question.id },
    ]);
  });
});

describe('readPrompt', () => {
  it('reads an issue to plan first', () => {
    expect(readPrompt('pick up issue 3 and create a plan for me to approve', null)).toStrictEqual({
      actions: [work([3], { planFirst: true })],
      kind: 'read',
    });
  });

  it('reads a stack of issues and a colleague to review in one prompt', () => {
    expect(
      readPrompt(
        'pick up issue 1 and get a PR open, self reviewed, stack on top of it for issue 2, and ' +
          "please review Maya's PR once she opens it",
        null,
      ),
    ).toStrictEqual({
      actions: [
        work([1, 2], { selfReview: true, stack: true }),
        { author: 'Maya', kind: 'review-when-opened' },
      ],
      kind: 'read',
    });
  });

  it.each([
    ['fix the CI on PR 20', { kind: 'fix-ci', pr: 20 }],
    ['rebase #21 please', { kind: 'rebase', pr: 21 }],
    ['review pull request 12', { kind: 'review-pr', pr: 12 }],
    ['address the review comments', { kind: 'address-feedback', pr: 22 }],
    ['merge it', { kind: 'merge', pr: 22 }],
  ])('reads "%s"', (text, action) => {
    expect(readPrompt(text, 22)).toStrictEqual({ actions: [action], kind: 'read' });
  });

  it('asks which pull request where none is named or open', () => {
    expect(readPrompt('merge it', null)).toMatchObject({
      kind: 'unread',
      why: expect.stringContaining('Which pull request') as string,
    });
  });
});

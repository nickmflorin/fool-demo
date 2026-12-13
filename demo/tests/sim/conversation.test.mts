import { beforeAll, describe, expect, it } from 'vitest';

import type { SimEvent } from '../../sim/events.mts';
import type { SayAction, World } from '../../sim/types.mts';

import { Issues } from '../../scenario/content.mts';
import { readProceed, readPrompt, readReply } from '../../sim/phrases.mts';
import { Nick, Teammate } from '../../sim/scenario.mts';
import { createWorld } from '../../sim/world.mts';

import { eventsOf, named, run, runUntil, startedOf } from './helpers.mts';
import { playPresetOne, PresetOne } from './preset-one.mts';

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

/**
 * Returns the number of a developer's pull request, or null where they have none.
 */
const prOf = (world: World, developer: string): null | number =>
  world.available(developer).prs.find(({ author }) => author === developer)?.number ?? null;

/**
 * Returns whose move a developer's conversation last said it is.
 */
const turnOf = (events: readonly SimEvent[], developer: string): string | undefined =>
  eventsOf(events, 'chat.turn')
    .filter(event => event.developer === developer)
    .at(-1)?.state;

const asked = (world: World, words: string): { events: SimEvent[]; id: string } => {
  const events = runUntil(world, () => questionOf(world, words) !== undefined, 60 * Minute);
  return { events, id: questionOf(world, words)?.id ?? '' };
};

describe('who is in a conversation', () => {
  it('starts with both developers, and runs nothing until one speaks', () => {
    const world = conversation();
    const events = run(world, 30 * Minute);
    expect(eventsOf(events, 'run.started').flatMap(({ developers }) => developers)).toStrictEqual([
      { login: 'nickmflorin', name: 'Nick' },
      { login: 'nicksfriend-ai', name: 'Teammate' },
    ]);
    expect(eventsOf(events, 'ci.run')).toStrictEqual([]);
    expect(eventsOf(events, 'agent.launched')).toStrictEqual([]);
    expect(world.finished).toBe(false);
  });

  it('announces a developer by the name given, and refuses the same name twice', () => {
    const world = conversation();
    const { id } = world.addDeveloper('Maya');
    expect(eventsOf(world.tick(1), 'developer.joined')).toContainEqual(
      expect.objectContaining({ developer: id, name: 'Maya' }),
    );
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
    expect(world.developers.map(({ name }) => name)).toStrictEqual([
      'Nick',
      'Teammate',
      'Maya',
      'Jonas',
    ]);
  });
});

/**
 * Lists the plans a developer was shown, each as its lines.
 */
const plansOf = (events: readonly SimEvent[], developer: string): string[] =>
  eventsOf(events, 'chat.plan')
    .filter(plan => plan.developer === developer)
    .map(({ lines }) => lines.map(({ text }) => text).join('\n'));

const Started = expect.stringMatching(/^On it\. planned-code-writer takes the code/) as string;

describe('a plan to approve', () => {
  /**
   * Plays a developer's prompt until Claude has written its plan and ended its turn.
   */
  const planned = (world: World, prompt = 'pick up issue 3 and plan it first'): SimEvent[] => {
    world.say(Nick, prompt);
    const events = run(world, 10);
    events.push(...runUntil(world, () => turnOf(events, Nick) === 'yours', 10 * Minute));
    return events;
  };

  it('writes the plan, asks nothing, and hands the turn over', () => {
    const world = conversation();
    const events = planned(world);
    const [plan = ''] = plansOf(events, Nick);
    expect(plan).toMatch(/^Plan for #3: .*\n\(branch feat\/3-\S+, base main\)\nChange: /);
    expect(plan.split('\n')).toStrictEqual(expect.arrayContaining(['Files', 'Tests', 'Agents']));
    expect(plan).toContain('- planned-code-writer: ');
    expect([
      ...eventsOf(events, 'chat.question'),
      ...world.prompts(),
      ...eventsOf(run(world, 20 * Minute), 'code.written'),
    ]).toStrictEqual([]);
  });

  it('starts writing once the developer agrees', () => {
    const world = conversation();
    planned(world);
    world.say(Nick, 'yes, go ahead with the plan');
    const events = run(world, 10 * Minute);
    expect(turnOf(events, Nick)).toBe('working');
    expect(eventsOf(events, 'code.written')).not.toStrictEqual([]);
  });

  it('revises the plan with what the developer says, and hands the turn over again', () => {
    const world = conversation();
    planned(world);
    const events = planned(world, 'keep cents whole');
    expect(
      eventsOf(events, 'chat.plan')
        .at(-1)
        ?.lines.filter(({ isChanged }) => isChanged)
        .map(({ text }) => text),
    ).toStrictEqual(['Changed: keep cents whole', '- (new) keep cents whole']);
  });

  it('frees the issue when the plan is turned down', () => {
    const world = conversation();
    planned(world);
    world.say(Nick, 'no, leave it');
    run(world, 10);
    expect(world.available(Nick).issues.find(({ number }) => number === 3)?.owner).toBeNull();
    expect(world.removeDeveloper(Nick)).toStrictEqual({ ok: true });
  });

  it('takes a request for other work as one, and keeps the plan waiting', () => {
    const world = conversation();
    planned(world);
    world.say(Nick, 'pick up issue 1');
    run(world, 10);
    expect(world.available(Nick).issues.find(({ number }) => number === 1)?.owner).toBe(Nick);
    world.say(Nick, 'go ahead with the plan for #3');
    expect(messagesOf(run(world, 10), Nick)).toContainEqual(Started);
  });

  it('approves the plan and does the rest where a yes asks for more', () => {
    const world = conversation();
    planned(world);
    world.say(Nick, 'yes, and pick up issue 4 too');
    expect(messagesOf(run(world, 10), Nick)).toStrictEqual([
      "I'll plan #4 and go straight on.",
      Started,
    ]);
  });

  it('says it cannot answer a question about the plan, and keeps it waiting', () => {
    const world = conversation();
    planned(world);
    world.say(Nick, 'why step 2?');
    expect(messagesOf(run(world, 10), Nick)).toStrictEqual([
      expect.stringContaining('The plan still waits'),
    ]);
    world.say(Nick, 'ok, go ahead');
    expect(messagesOf(run(world, 10), Nick)).toContainEqual(Started);
  });

  it('asks which plan a change is for where two wait', () => {
    const world = conversation();
    planned(world, 'pick up issues 2 and 3 and plan them first');
    world.say(Nick, 'keep it simple');
    expect(messagesOf(run(world, 10), Nick)).toContain('Which plan should I change, #2 or #3?');
  });
});

describe('whose move it is', () => {
  it('starts with each developer, and is sent only when it changes', () => {
    const world = conversation();
    world.say(Nick, 'pick up issue 4');
    const turns = eventsOf(run(world, 60 * Minute), 'chat.turn');
    for (const { id } of world.developers) {
      const states = turns.flatMap(({ developer, state }) => (developer === id ? [state] : []));
      expect(states[0]).toBe('yours');
      expect(states.filter((state, index) => state === states[index - 1])).toStrictEqual([]);
    }
    expect(turnOf(turns, Teammate)).toBe('yours');
  });

  it.each([7, 8, 9, 10])('is never handed over before the plan is written, at seed %i', seed => {
    const world = createWorld({ mode: 'manual', scenario: 'conversation', seed });
    world.tick(0);
    world.say(Nick, 'pick up issue 3 and create a plan for me to approve');
    const events = runUntil(world, () => world.time > 5 * Minute, 10 * Minute);
    const handedOver = events.findIndex(
      event => event.kind === 'chat.turn' && event.developer === Nick && event.state === 'yours',
    );
    expect(plansOf(events.slice(0, handedOver), Nick)).toHaveLength(1);
  });

  it("stays with Claude while agents run, and is the developer's while only CI does", () => {
    const world = conversation();
    world.say(Nick, 'go', [work([4])]);
    const events = runUntil(world, () => prOf(world, Nick) !== null, 60 * Minute);
    expect(turnOf(events, Nick)).toBe('working');
    world.answer(asked(world, 'Self-review').id, 'no');
    events.push(...run(world, 2 * Minute));
    expect(turnOf(events, Nick)).toBe('yours');
    expect(world.available(Nick).prs.at(-1)?.checks).toBe('pending');
  });
});

describe('the two developers', () => {
  it("asks the teammate about Nick's review of a pull request of theirs", () => {
    const world = conversation();
    world.say(Teammate, 'pick up issue 4');
    const opened = runUntil(world, () => prOf(world, Teammate) !== null, 60 * Minute);
    world.answer(questionOf(world, 'Self-review')?.id ?? '', 'no');
    world.say(Nick, `review PR ${String(prOf(world, Teammate) ?? 0)}`);
    const events = [...opened, ...run(world, 30 * Minute)];
    expect(messagesOf(events, Teammate)).toContainEqual(
      expect.stringMatching(/^Nick (?:approved|requested changes on) #11/),
    );
    expect(eventsOf(events, 'chat.question').every(({ developer }) => developer === Teammate)).toBe(
      true,
    );
  });

  it('reviews what the teammate opens once they have reviewed it themselves', () => {
    const world = conversation();
    world.say(Nick, "review my teammate's PR once it is open");
    expect(eventsOf(run(world, 10 * Minute), 'review.posted')).toStrictEqual([]);
    world.say(Teammate, 'pick up issue 4 with a self review, and address the feedback');
    const posted = eventsOf(run(world, 60 * Minute), 'review.posted');
    expect(posted.map(({ reviewer }) => reviewer).slice(0, 2)).toStrictEqual([Teammate, Nick]);
  });
});

describe('preset 1', () => {
  const at = new Map<string, number>();
  let events: SimEvent[];
  let world: World;

  beforeAll(() => {
    const beat = (name: string, happened: boolean): void => {
      if (happened && !at.has(name)) {
        at.set(name, Math.round(world.time / 6) / 10);
      }
    };

    ({ events, world } = playPresetOne((played, told) => {
      world = played;
      beat('first plan', eventsOf(told, 'chat.plan').length > 0);
      beat(
        'first plan changed',
        eventsOf(told, 'chat.plan').some(({ revision }) => revision > 0),
      );
      beat('first held write', eventsOf(told, 'gate.held').length > 0);
      beat('first writers', named(told, 'planned-code-writer').length > 0);
      beat(
        'first refused commit',
        eventsOf(told, 'commit.run').some(({ state }) => state === 'refused'),
      );
      beat('first review posted', eventsOf(told, 'review.posted').length > 0);
      beat(
        'first CI failure',
        eventsOf(told, 'ci.run').some(({ state }) => state === 'failed'),
      );
      beat(
        'first merge',
        eventsOf(told, 'pr.state').some(({ merged }) => merged),
      );
    }));
    beat('end', true);
  });

  it('plays the whole loop: a failed CI run fixed, and all three pull requests merged', () => {
    expect(world.available(Nick).prs.map(({ author, state }) => [author, state])).toStrictEqual([
      [Teammate, 'merged'],
      [Nick, 'merged'],
      [Nick, 'merged'],
    ]);
    expect(
      new Set(
        eventsOf(events, 'ci.run')
          .filter(({ state }) => state === 'failed')
          .map(({ pullRequest }) => pullRequest),
      ),
    ).toStrictEqual(new Set([11, 13]));
  });

  it('reaches each main beat at the world-minute the video is tuned to', () => {
    expect(Object.fromEntries(at)).toStrictEqual({
      end: 84.7,
      'first CI failure': 42.5,
      'first held write': 1.4,
      'first merge': 62,
      'first plan': 1.4,
      'first plan changed': 2.2,
      'first refused commit': 16.8,
      'first review posted': 21,
      'first writers': 2.6,
    });
  });

  it('plans on a draft pull request that nobody reviews before its code is in', () => {
    const [opened] = eventsOf(events, 'pr.state').filter(({ pullRequest }) => pullRequest === 11);
    expect(opened).toMatchObject({ isDraft: true, title: 'docs(plans): plan the expiry window' });
    const coded = eventsOf(events, 'pr.state').find(
      ({ pullRequest, title }) => pullRequest === 11 && title.startsWith('feat'),
    );
    expect(
      named(events, 'pr-reviewer').find(({ label }) => label?.startsWith('#11'))?.seq,
    ).toBeGreaterThan(coded?.seq ?? Infinity);
  });

  it('shows the plan on the draft, and what its developer had changed, under one id', () => {
    const plans = eventsOf(events, 'chat.plan').filter(({ developer }) => developer === Teammate);
    expect(plans.map(({ revision }) => revision)).toStrictEqual([0, 1]);
    const planning = named(events, 'docs-writing-plan').map(({ id }) => id);
    expect([...new Set(plans.map(({ id }) => id))]).toStrictEqual(planning);
    expect(
      plans
        .at(-1)
        ?.lines.filter(({ isChanged }) => isChanged)
        .map(({ text }) => text),
    ).toStrictEqual([
      `- (new) ${PresetOne[Teammate][1]}`,
      `- Dec112026: ${PresetOne[Teammate][1]}`,
    ]);
    expect(eventsOf(events, 'node.ended')).toContainEqual(
      expect.objectContaining({ id: planning.at(0), summary: 'plan settled' }),
    );
  });

  it('shows every agent of the cast by its name, and what it works on', () => {
    const cast = new Map(
      startedOf(events)
        .filter(({ node }) => node === 'agent')
        .map(({ label, name }) => [name, label]),
    );
    expect([...cast.keys()]).toStrictEqual(
      expect.arrayContaining([
        'code-fixer',
        'design-writer',
        'planned-code-writer',
        'pr-reviewer',
        'prose-writer',
        'test-writer',
      ]),
    );
    for (const name of ['design-writer', 'planned-code-writer', 'prose-writer', 'test-writer']) {
      expect(cast.get(name)).toMatch(/^#\d+ \S+\.(?:md|mts)(?: \+\d+)?$/);
    }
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
    world.say(Nick, 'go', [work([5])]);
    world.say(Nick, 'order me a pizza');
    const events = run(world, Minute);
    expect(messagesOf(events, Nick)).toStrictEqual([
      expect.stringContaining('#5 needs a design'),
      expect.stringContaining("I'm not sure what to do with that"),
    ]);
    expect(eventsOf(events, 'agent.launched')).toStrictEqual([]);
  });
});

describe('the board', () => {
  it('is the issues the live demo seeds, with no pull request open', () => {
    const { issues, prs } = conversation().available(Nick);
    expect(prs).toStrictEqual([]);
    expect(issues.map(({ key, number }) => [number, key])).toStrictEqual(
      Issues.map(({ key }, index) => [index + 1, key]),
    );
  });

  it('can pick up every seeded issue that is ready', () => {
    const world = conversation();
    const ready = world.available(Nick).issues.filter(issue => issue.ready);
    world.say(Nick, 'all', [work(ready.map(({ number }) => number))]);
    run(world, 60 * Minute);
    expect(world.available(Nick).prs).toHaveLength(ready.length);
  });

  it('says why each issue cannot be picked up', () => {
    const world = conversation();
    world.say(Teammate, 'go', [work([4])]);
    run(world, 10);
    for (const issue of [4, 5, 99]) {
      world.say(Nick, 'go', [work([issue])]);
    }
    expect(messagesOf(run(world, 10), Nick)).toStrictEqual([
      expect.stringContaining('Teammate is already working on #4'),
      expect.stringContaining('#5 needs a design'),
      expect.stringContaining('there is no issue #99'),
    ]);
  });

  it('gives a draft no CI until its author marks it ready', () => {
    const world = conversation();
    world.say(Nick, 'go', [work([4], { addressFeedback: true, draft: true, selfReview: true })]);
    const draft = asked(world, 'mark it ready');
    expect(eventsOf(draft.events, 'ci.run')).toStrictEqual([]);
    world.answer(draft.id, 'once');
    expect(eventsOf(run(world, 5 * Minute), 'ci.run')).not.toStrictEqual([]);
  });
});

describe("Claude's side of a conversation", () => {
  const playedWith = (choice: 'no' | 'once'): { events: SimEvent[]; world: World } => {
    const world = conversation();
    world.say(Nick, 'go', [work([3])]);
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

  it('shows each write, rule read and check', () => {
    const { events } = playedWith('once');
    const tools = new Set(eventsOf(events, 'chat.tool').map(({ tool }) => tool));
    expect([...tools]).toStrictEqual(
      expect.arrayContaining(['Commit hook', 'Edit', 'Read', 'Review', 'Stop hook', 'Write']),
    );
  });

  it('says which file a rebase conflicts on', () => {
    const { events } = playedWith('once');
    const conflicts = messagesOf(events, Teammate).filter(text => text.includes('conflicts with'));
    expect(conflicts.every(text => /on \S+\.mts/.test(text))).toBe(true);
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
    world.say(Nick, 'go', [work([4])]);
    const question = asked(world, 'Self-review');
    const { pr } = world.available(Nick).issues.find(({ number }) => number === 4) ?? {};
    world.say(Nick, 'self review it', [{ kind: 'review-pr', pr: pr ?? 0 }]);
    expect(eventsOf(run(world, Minute), 'chat.answered')).toMatchObject([
      { answer: 'no longer needed', id: question.id },
    ]);
  });
});

describe('a merge asked for in advance', () => {
  /**
   * Plays Nick's issue 1, reviewed by the Teammate, for two hours. Nick says `then` once the pull
   * request is open and `last` a minute later, yes to every question but one about the merge.
   */
  const played = (prompt: string, then: string, last = ''): SimEvent[] => {
    const world = conversation();
    world.say(Nick, prompt);
    world.say(Teammate, "review Nick's pull request when he opens it");
    const events = runUntil(world, () => prOf(world, Nick) !== null, 60 * Minute);

    const answering = (seconds: number): void => {
      events.push(
        ...runUntil(
          world,
          () => {
            for (const { id, text } of world.prompts()) {
              world.answer(id, /merge/i.test(text) ? 'no' : 'once');
            }
            return false;
          },
          seconds,
        ),
      );
    };

    world.say(Nick, then);
    answering(Minute);
    if (last !== '') {
      world.say(Nick, last);
    }
    answering(119 * Minute);
    return events;
  };

  const merged = '#11 is merged into main.';

  it('is made once the pull request is approved and green, with no question about it', () => {
    const events = played('pick up issue 1', 'merge my PR once it is approved');
    const said = messagesOf(events, Nick);
    expect(said).toContainEqual(
      expect.stringMatching(/^I'll merge #11 as soon as it can be\. Now: /),
    );
    expect(said.indexOf('Teammate approved #11.')).toBeGreaterThan(-1);
    expect(said.indexOf(merged)).toBeGreaterThan(said.indexOf('Teammate approved #11.'));
    expect(
      eventsOf(events, 'chat.question').filter(({ prompt }) => /merge/i.test(prompt)),
    ).toStrictEqual([]);
  });

  it.each([
    "don't merge it",
    "don't merge PR 11",
    'hold the merge',
    'never mind the merge',
    "I'll merge it myself",
    'leave it unmerged',
    'stop',
    'wait, not yet',
    "actually, don't merge my PR",
    "I changed my mind, don't merge #11",
  ])('is called off by "%s"', words => {
    const said = messagesOf(
      played('pick up issue 1', 'merge my PR once it is approved', words),
      Nick,
    );
    expect(said).toContain("Okay, I won't merge #11 unless you ask me to.");
    expect(said).not.toContain(merged);
  });

  it('is called off where it was asked for with the issue', () => {
    const said = messagesOf(
      played('pick up issue 1 and merge it when it is ready', "don't merge it"),
      Nick,
    );
    expect(said).toContain(
      "I'll plan #1 and go straight on. I'll merge it once it is approved and CI passes.",
    );
    expect(said).not.toContain(merged);
  });

  it('says what it waits for where nobody approves', () => {
    const world = conversation();
    world.say(Nick, 'pick up issue 1 and get it merged');
    const events = runUntil(
      world,
      () => {
        for (const { id } of world.prompts()) {
          world.answer(id, 'always');
        }
        return false;
      },
      120 * Minute,
    );
    expect(messagesOf(events, Nick).at(-1)).toBe(
      "CI passed, but I can't merge yet: #11 has no approval. I'll merge it after that.",
    );
  });

  it('is called off before there is a pull request, and while a plan waits', () => {
    const world = conversation();
    world.say(Nick, 'pick up issue 1 with a plan and merge it when it is ready');
    const events = runUntil(world, () => false, 5 * Minute);
    world.say(Nick, "don't merge it");
    events.push(...run(world, 10));
    expect(messagesOf(events, Nick)).toContain(
      "Okay, I won't merge the pull request for #1 unless you ask me to.",
    );
    expect(plansOf(events, Nick)).toHaveLength(1);
  });
});

describe('a typed answer to a question', () => {
  /**
   * Plays Nick's issue 4 until the self-review question, and types an answer to it.
   */
  const answered = (text: string): { events: SimEvent[]; world: World } => {
    const world = conversation();
    world.say(Nick, 'go', [work([4])]);
    world.answer(asked(world, 'Self-review').id, 'no', text);
    return { events: run(world, 30), world };
  };

  it('takes a plain yes or no as one', () => {
    expect(named(answered('yes please, go ahead').events, 'pr-self-reviewing')).toHaveLength(1);
    const { events, world } = answered('no thanks');
    expect(named(events, 'pr-self-reviewing')).toStrictEqual([]);
    expect(questionOf(world, 'Self-review')).toBeUndefined();
  });

  it('acts on words that ask for something else', () => {
    expect(
      named(answered('do a self review of it first').events, 'pr-self-reviewing'),
    ).toHaveLength(1);
  });

  it('says it did not act on words it cannot read, and asks again', () => {
    const { events, world } = answered('please fix only the first one');
    expect(messagesOf(events, Nick)).toContainEqual(
      expect.stringContaining('I didn\'t act on "please fix only the first one"'),
    );
    expect(eventsOf(events, 'chat.answered')).toMatchObject([
      { answer: 'please fix only the first one' },
    ]);
    expect(questionOf(world, 'Self-review')).toBeDefined();
  });
});

describe('readReply', () => {
  it.each([
    ['yes', 'yes'],
    ['sure, go ahead', 'yes'],
    ['lgtm', 'yes'],
    ['yes, go ahead with the plan', 'yes'],
    ['the plan looks good', 'yes'],
    ['not yet', 'wait'],
    ['wait', 'wait'],
    ['hold on', 'wait'],
    ['no, hold on', 'wait'],
    ['no wait', 'wait'],
    ['no, not yet', 'wait'],
    ['hang on', 'wait'],
    ['not so fast', 'wait'],
    ['yes but wait', 'wait'],
    ['no, wait a second', 'wait'],
    ['I hate it', 'wait'],
    ['ok no', 'no'],
    ['not this one', 'no'],
    ['no, leave it', 'no'],
    ["don't", 'no'],
    ['leave it for now, thanks', 'no'],
    ['yes but only the first one', 'words'],
    ['no, rebase it first', 'words'],
    ['please fix only the first one', 'words'],
    ['drop it', 'no'],
    ['never mind', 'no'],
    ["let's do it", 'yes'],
    ['go with a Map', 'words'],
    ['why step 2?', 'question'],
    ["what's the weather", 'question'],
    ['what about using a Map?', 'words'],
  ])('reads "%s" as %s', (text, reply) => {
    expect(readReply(text)).toBe(reply);
  });
});

describe('readPrompt', () => {
  const open = { openOf: (): number[] => [], own: [22] };

  it('reads an issue to plan first', () => {
    expect(readPrompt('pick up issue 3 and create a plan for me to approve', open)).toStrictEqual({
      actions: [work([3], { planFirst: true })],
      kind: 'read',
      missed: [],
    });
  });

  it('reads both ways of asking for a plan, and an issue picked up with neither', () => {
    expect([
      readPrompt(PresetOne[Nick][0], open),
      readPrompt(PresetOne[Teammate][0], open),
      readPrompt('pick up issue 4 and get a draft PR open and do a self review', open),
    ]).toStrictEqual([
      { actions: [work([1], { planFirst: true })], kind: 'read', missed: [] },
      { actions: [work([7], { planOnPr: true })], kind: 'read', missed: [] },
      { actions: [work([4], { draft: true, selfReview: true })], kind: 'read', missed: [] },
    ]);
  });

  it('reads a go-ahead with what it asks for beside it, for the planned issue and the rest', () => {
    expect([
      readProceed(PresetOne[Nick][2], 1, open),
      readProceed(PresetOne[Teammate][2], 7, open),
      readProceed('yes, then plan issue 2', 1, open),
    ]).toStrictEqual([
      {
        actions: [
          work([2], { selfReview: true, stack: true }),
          { author: '@nicksfriend-ai', issues: [7], kind: 'review-when-opened' },
        ],
        missed: [],
        options: ['selfReview'],
      },
      {
        actions: [{ author: '@nickmflorin', issues: [1, 2], kind: 'review-when-opened' }],
        missed: [],
        options: ['selfReview'],
      },
      { actions: [work([2], { planFirst: true })], missed: [], options: [] },
    ]);
  });

  it.each(['looks good, proceed', 'also cover a threshold of zero', 'yes but only step one'])(
    'reads nothing beside the go-ahead in "%s"',
    text => {
      expect(readProceed(text, 1, open)).toBeNull();
    },
  );

  it.each([
    ['fix the CI on PR 20', { kind: 'fix-ci', pr: 20 }],
    ['rebase #21 please', { kind: 'rebase', pr: 21 }],
    ['review pull request 12', { kind: 'review-pr', pr: 12 }],
    ['address the review comments', { kind: 'address-feedback', pr: 22 }],
    ['merge it', { kind: 'merge', pr: 22 }],
    ['mark it ready for review', { kind: 'mark-ready', pr: 22 }],
    ['work on #3', work([3])],
    ['pick up issue three', work([3])],
    ['pick up issues 1-3', work([1, 2, 3])],
    ["pick up issue 1 but don't self review it", work([1])],
    ['pick up issue 4, no plan needed', work([4])],
    ['stack issue 2 on PR 16', { ...work([2], { stack: true }), on: 16 }],
    [
      'review my teammate PR when it is open',
      { author: 'teammate', kind: 'review-when-opened' as const },
    ],
  ])('reads "%s"', (text, action) => {
    expect(readPrompt(text, open)).toStrictEqual({
      actions: [action],
      kind: 'read',
      missed: [],
    });
  });

  it.each([
    [
      'My teammate is working on issue 7. Once their PR is open, review it',
      [{ author: 'teammate', issues: [7], kind: 'review-when-opened' }],
    ],
    [
      "@nicksfriend-ai is fixing issue 7, so pick up issue 1 and review their PR when it's ready",
      [work([1]), { author: '@nicksfriend-ai', issues: [7], kind: 'review-when-opened' }],
    ],
    [
      "review @nicksfriend-ai's PR for issue 7 once it's in the review queue",
      [{ author: '@nicksfriend-ai', issues: [7], kind: 'review-when-opened' }],
    ],
    [
      'when @nicksfriend-ai opens a PR for issue 7, review it',
      [{ author: '@nicksfriend-ai', issues: [7], kind: 'review-when-opened' }],
    ],
    ['my teammate is working on issue 7, so pick up issue 1', [work([1])]],
    ['pick up issue 3 while my teammate @nicksfriend-ai is working on issue 7', [work([3])]],
  ] as const)("takes someone else's work as told, not asked for: %s", (text, actions) => {
    expect(readPrompt(text, { openOf: () => [], own: [] })).toStrictEqual({
      actions,
      kind: 'read',
      missed: [],
    });
  });

  it('waits for the pull request of the work it was told of, and not for another', () => {
    const world = conversation();
    world.say(Nick, 'pick up issues 1 and 4');
    world.say(
      Teammate,
      '@nickmflorin is working on issue 4. Once their PR is in the review queue, review it',
    );
    const events = runUntil(
      world,
      () => {
        for (const { id } of world.prompts()) {
          world.answer(id, 'once');
        }
        return false;
      },
      60 * Minute,
    );
    expect(messagesOf(events, Teammate)).toContain(
      "I'll review @nickmflorin's pull request for #4 once it is in the review queue.",
    );
    const issues = new Map(
      eventsOf(events, 'pr.state').map(({ issue, pullRequest }) => [pullRequest, issue]),
    );
    expect(
      new Set(
        eventsOf(events, 'review.posted')
          .filter(({ reviewer }) => reviewer === Teammate)
          .map(({ pullRequest }) => issues.get(pullRequest)),
      ),
    ).toStrictEqual(new Set([4]));
  });

  it('names the parts of a prompt it read nothing from', () => {
    expect([
      readPrompt('pick up issue 1, then order pizza and write the release notes', open),
      readPrompt("review Nick's pull request when he opens it and merge it", { ...open, own: [] }),
    ]).toMatchObject([
      { missed: ['order pizza', 'write the release notes'] },
      { actions: [{ author: 'Nick' }], missed: ['merge it'] },
    ]);
  });

  it('reads a review asked for before the pull request is mentioned', () => {
    expect(
      readPrompt('pick up issue 1, and once my colleague opens his PR, review it', open),
    ).toStrictEqual({
      actions: [work([1]), { author: 'colleague', kind: 'review-when-opened' }],
      kind: 'read',
      missed: [],
    });
  });

  it.each([
    ["don't pick up issue 1"],
    ["don't review PR 11"],
    ["don't review my colleague's PR"],
    ['assign issue 1 to my teammate'],
    ['stop working on issue 1'],
    ['let my teammate handle issue 1'],
    ['is issue 1 done?'],
    ['when will issue 1 be done?'],
    ['pick up everything but issue 5'],
    ['pick up issue 1 unless it is taken'],
    ['merge PR 12 but not before CI passes'],
    ['merge it after lunch'],
    ['let my teammate merge it'],
    ['explain issue 3 to me'],
    ['put issue 1 on hold'],
    ['pick up neither issue 1 nor issue 2'],
    ["unless it's hard, pick up issue 1"],
    ["pick up issue 1 only if it's easy"],
    ['after issue 1 is merged, pick up issue 2'],
    ['maybe pick up issue 1 later'],
    ['it would be bad to pick up issue 1'],
    ['nobody should pick up issue 1'],
    ["I'll pick up issue 1 myself"],
    ['let me take issue 1'],
    ['let me merge it'],
    ['I want to merge it'],
    ['merge it tomorrow'],
    ['merge it if my lead says it is ready'],
    ['merge PR 12 once PR 11 is merged'],
    ['pick up issue 1 as soon as issue 2 is merged'],
    ['rebase PR 12 except if it is green'],
  ])('starts nothing for "%s"', text => {
    expect(readPrompt(text, open).kind).toBe('unread');
  });

  it.each([
    ['pick up issue 3 but skip issue 4', [work([3])], []],
    ['pick up issue 1 and open a PR, but hold the merge', [work([1])], []],
    ['pick up issues 1, 2 and 3 but not 2', [work([1, 3])], []],
    ['pick up issues 1-4 except 3', [work([1, 2, 4])], []],
    ['pick up issue 1 instead of issue 2', [work([1])], []],
    ['my teammate will do issue 4 so pick up issue 1', [work([1])], []],
    ["why don't you pick up issue 1", [work([1])], []],
    [
      'pick up issue 1 by friday and merge when ready',
      [work([1])],
      ['by friday', 'merge when ready'],
    ],
    [
      'stack issue 3 on PR 11 and issue 7 on PR 12',
      [
        { ...work([3], { stack: true }), on: 11 },
        { ...work([7], { stack: true }), on: 12 },
      ],
      [],
    ],
    ['stack issue 3 on my PR', [{ ...work([3], { stack: true }), on: 22 }], []],
    [
      'review 11, rebase 12',
      [
        { kind: 'review-pr', pr: 11 },
        { kind: 'rebase', pr: 12 },
      ],
      [],
    ],
    ['leave issue 4 for my teammate and pick up issue 3', [work([3])], []],
    ['pick up issue 1 and let me do the merge', [work([1])], []],
    ['pick up issue 1 and let me handle merging', [work([1])], []],
    ["pick up issue 1, I'll merge it myself", [work([1])], []],
    ['pick up issue 1 and let me review the plan', [work([1], { planFirst: true })], []],
    ['pick up issue 1 but show me the plan first', [work([1], { planFirst: true })], []],
    ['pick up issue 1 and get it merged', [work([1], { mergeWhenReady: true })], []],
    ["pick up issue 1 and merge it once it's approved", [work([1], { mergeWhenReady: true })], []],
    [
      'take issue 1 and have it reviewed and merged',
      [work([1], { mergeWhenReady: true, selfReview: true })],
      [],
    ],
    ['pick up issue 1, and if CI fails, fix it', [work([1], { fixCi: true })], []],
    ['issue 1 is done, pick up issue 2', [work([2])], []],
    ['pick up issue 1 when you can', [work([1])], []],
    ['hey Claude, would you mind picking up issue 1?', [work([1])], []],
    ['merge my PR once it is approved', [{ kind: 'merge', pr: 22, whenReady: true }], []],
    ['merge PR 12 when CI is green', [{ kind: 'merge', pr: 12, whenReady: true }], []],
    ['after PR 12 is approved, merge it', [{ kind: 'merge', pr: 12, whenReady: true }], []],
    ['merge PR 12', [{ kind: 'merge', pr: 12 }], []],
    [
      'fix the comments and merge it',
      [
        { kind: 'address-feedback', pr: 22 },
        { kind: 'merge', pr: 22, whenReady: true },
      ],
      [],
    ],
    ['pick up issue 1; close issue 2', [work([1])], ['close issue 2']],
    ['pick up issue 1 and never fix CI yourself', [work([1])], []],
    ['pick up issue 3 without a self review', [work([3])], []],
    ["pick up issue 3 but don't touch the API", [work([3])], ["don't touch the API"]],
    ['grab issues 1 through 3 and stack them', [work([1, 2, 3], { stack: true })], []],
    ['please do issue 2 then issue 4, each as a draft', [work([2, 4], { draft: true })], []],
    ['open a draft PR for issue 4', [work([4], { draft: true })], []],
    ['pick up issue 1 by friday', [work([1])], ['by friday']],
    ['pick up issues 3-1', [work([3, 2, 1])], []],
    ['pick up issue 3 and review PR 11', [work([3]), { kind: 'review-pr', pr: 11 }], []],
    [
      'review PR 11 and rebase PR 12',
      [
        { kind: 'review-pr', pr: 11 },
        { kind: 'rebase', pr: 12 },
      ],
      [],
    ],
    [
      'fix CI on PR 12 and then rebase it',
      [
        { kind: 'fix-ci', pr: 12 },
        { kind: 'rebase', pr: 12 },
      ],
      [],
    ],
  ] as const)('does what "%s" asks and no more', (text, actions, missed) => {
    expect(readPrompt(text, open)).toStrictEqual({ actions, kind: 'read', missed });
  });

  it('does nothing it is told not to, however the refusal is put', () => {
    const refusals = [
      "don't",
      'do not',
      'never',
      'please dont',
      "you shouldn't",
      "I'd rather you didn't",
      "I don't want you to",
      "we won't",
      'avoid having to',
      'no need to',
      'it would be bad to',
      'nobody should',
      'let me',
      "I'll",
    ];
    const requests = [
      'pick up issue 1',
      'work on #1',
      'merge PR 12',
      'merge it',
      'rebase PR 12',
      'review PR 11',
      'fix CI on PR 12',
      'mark it ready for review',
      "review my teammate's PR",
    ];
    expect(
      refusals.flatMap(refusal =>
        requests
          .map(request => `${refusal} ${request}`)
          .filter(text => readPrompt(text, { openOf: () => [11], own: [12] }).kind === 'read'),
      ),
    ).toStrictEqual([]);
  });

  it('keeps the rest of a prompt and drops only what it refuses', () => {
    const tails = [
      "don't merge it",
      'hold the merge',
      'never merge',
      'no merging',
      'without merging',
    ];
    expect(
      tails.map(tail => readPrompt(`pick up issue 1 with a self review, but ${tail}`, open)),
    ).toStrictEqual(
      tails.map(() => ({ actions: [work([1], { selfReview: true })], kind: 'read', missed: [] })),
    );
  });

  it("never takes a colleague's pull request still to come for the developer's own", () => {
    expect(
      readPrompt("review Nick's pull request when he opens it and merge it", open),
    ).toStrictEqual({
      actions: [{ author: 'Nick', kind: 'review-when-opened' }],
      kind: 'read',
      missed: ['merge it'],
    });
  });

  it('says what it can do where that is what is asked', () => {
    expect(JSON.stringify(readPrompt('what can you do?', open))).toContain(
      '"why":"I can pick up an issue',
    );
  });

  it('lists the candidates where a pull request is not named', () => {
    expect(readPrompt('merge it', { ...open, own: [11, 12] })).toStrictEqual({
      kind: 'unread',
      why: 'Which pull request? Open: #11, #12.',
    });
  });

  it('tells a pull request still to come from those already open', () => {
    const board = { ...open, openOf: () => [11, 12] };
    expect([
      readPrompt("review my teammate's PR when it opens", board),
      readPrompt("review the teammate's PRs", board),
      readPrompt("review the teammate's PR", board),
    ]).toMatchObject([
      { actions: [{ author: 'teammate', kind: 'review-when-opened' }] },
      { actions: [{ pr: 11 }, { pr: 12 }] },
      { kind: 'unread' },
    ]);
  });
});

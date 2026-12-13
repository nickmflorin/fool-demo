import { describe, expect, it, vi } from 'vitest';

import type { ConversationSession } from '../../mission-control/src/entry/session.ts';

import {
  drawEngine,
  engineRunClock,
  stepEngine,
  withSpeed,
} from '../../mission-control/src/engine.ts';
import { isWriting, releaseWords, returnWords } from '../../mission-control/src/entry/host.ts';
import { createEnding, createPresenter } from '../../mission-control/src/entry/presenter.ts';
import { loadPreset } from '../../mission-control/src/entry/presets.ts';
import {
  conversationKey,
  drawConversation,
  resumeOnWords,
  startConversation,
  startLiveConversation,
  tickConversation,
} from '../../mission-control/src/entry/session.ts';
import { engineKey, tickView } from '../../mission-control/src/host.ts';
import { NoKey } from '../../mission-control/src/keys.ts';
import { treeTab } from '../../mission-control/src/render/tree.ts';

import { scriptedLiveWorld } from './live-world.mts';

const open = (preset: null | string = null): ConversationSession => {
  const session = startConversation(
    { agents: 'scripted', name: 'dev' },
    preset === null ? null : loadPreset(preset),
  );
  if (session === null) {
    throw new Error('a scripted profile opens on its conversations');
  }
  return session;
};

const play = (session: ConversationSession, from: number, seconds: number): void => {
  for (let now = from; now <= from + seconds; now += 0.1) {
    session.engine.run = stepEngine(session.engine.run, 0.1);
    tickConversation(session, now);
  }
};

const press = (session: ConversationSession, input: string, key = {}, now = 0) =>
  conversationKey(session, input, { ...NoKey, ...key }, now, 20);

const type = (session: ConversationSession, text: string): void => {
  press(session, text);
  press(session, '', { return: true });
};

const entriesOf = (session: ConversationSession, index: number) =>
  session.entry.chat.conversations.at(index)?.entries ?? [];

describe('the view a run opens on', () => {
  it('shows Nick and the Teammate, with nothing asked of either', () => {
    const session = open();
    expect(session.entry.tiles.map(({ name }) => name)).toStrictEqual(['Nick', 'Teammate']);
    expect([0, 1].flatMap(index => entriesOf(session, index))).toStrictEqual([]);
  });

  it('leaves live agents to a world of their own', () => {
    expect(startConversation({ agents: 'live', name: 'live' }, null)).toBeNull();
  });
});

describe('a conversation with real agents', () => {
  const openLive = () => {
    const world = scriptedLiveWorld();
    return {
      said: vi.spyOn(world, 'say'),
      session: startLiveConversation({ name: 'live' }, null, world),
    };
  };

  it('says nothing to an agent until the presenter lets them start', () => {
    const { said, session } = openLive();
    type(session, 'pick up issue 4');
    press(session, '', { rightArrow: true });
    type(session, 'review the open pull request');
    play(session, 0, 30);
    expect(said).not.toHaveBeenCalled();
    releaseWords(session.entry, session.world);
    expect(said).toHaveBeenCalledTimes(2);
    expect(said).toHaveBeenNthCalledWith(1, session.entry.tiles.at(0)?.login, 'pick up issue 4');
    press(session, '', { leftArrow: true });
    type(session, 'and issue 5');
    expect(said).toHaveBeenCalledTimes(3);
  });

  it('gives the words back where the presenter says no, and asks again the next time', () => {
    const { said, session } = openLive();
    type(session, 'pick up issue 4');
    returnWords(session.entry);
    expect(session.entry.tiles.at(0)?.input).toBe('pick up issue 4');
    expect(session.entry.sent).toBe(0);
    press(session, '', { return: true });
    expect(session.entry.held).toHaveLength(1);
    expect(said).not.toHaveBeenCalled();
  });

  it('keeps the agents’ own speed', () => {
    const { session } = openLive();
    expect(withSpeed(session.engine.run, 20).speed).toBe(1);
  });

  it('says what stopped the agents', () => {
    const { session } = openLive();
    const frame = drawConversation(
      {
        ...session,
        live: scriptedLiveWorld('The usage limit is reached.'),
      },
      { cols: 220, now: 0, profile: { agents: 'live', github: 'real', name: 'live' }, rows: 64 },
    ).toPlain();
    expect(frame).toContain('✗ The usage limit is reached.');
    expect(frame).not.toContain('×1');
  });
});

describe('the arrows between the tiles', () => {
  it('stop at the ends, so an answer never goes to the wrong developer', () => {
    const session = open();
    press(session, '', { leftArrow: true });
    expect(session.entry.focus).toBe(0);
    press(session, '', { rightArrow: true });
    press(session, '', { rightArrow: true });
    expect(session.entry.focus).toBe(1);
    press(session, '', { leftArrow: true });
    expect(session.entry.focus).toBe(0);
  });
});

describe('typing in a tile', () => {
  it("sends the words to that tile's developer", () => {
    const session = open();
    press(session, '', { rightArrow: true });
    type(session, 'pick up issue 4');
    play(session, 0, 1);
    expect(entriesOf(session, 0)).toStrictEqual([]);
    expect(entriesOf(session, 1).at(0)).toStrictEqual({ kind: 'prompt', text: 'pick up issue 4' });
  });

  it('types a rehearsed prompt from one key, and sends it at once on enter', () => {
    const session = open('2');
    press(session, 'x');
    play(session, 0, 1);
    const prompt = session.entry.preset?.developers.at(0)?.turns.at(0)?.prompt ?? '';
    const shown = session.entry.tiles.at(0)?.input ?? '';
    expect(shown).not.toBe('');
    expect(prompt.startsWith(shown)).toBe(true);
    press(session, '', { return: true }, 1);
    play(session, 1, 1);
    expect(entriesOf(session, 0).at(0)).toStrictEqual({ kind: 'prompt', text: prompt });
  });
});

describe('a rehearsed reply', () => {
  const reply = { prompt: 'yes, go ahead', when: 'your move' } as const;

  const replying = (isYourMove: boolean): ConversationSession => {
    const session = open();
    session.entry.tiles.forEach(tile => {
      tile.turns = [reply];
    });
    session.entry.chat = {
      ...session.entry.chat,
      conversations: session.entry.chat.conversations.map(row => ({ ...row, isYourMove })),
    };
    return session;
  };

  const inputOf = (session: ConversationSession): string => session.entry.tiles.at(0)?.input ?? '';

  it('types itself once it has been the presenter’s move for two seconds', () => {
    const session = replying(true);
    play(session, 0, 1.8);
    expect(inputOf(session)).toBe('');
    play(session, 1.9, 0.6);
    expect(inputOf(session)).not.toBe('');
    expect(reply.prompt.startsWith(inputOf(session))).toBe(true);
  });

  it('leaves time to read a plan where its preset gives the wait', () => {
    const planned = loadPreset('2').developers.at(0)?.turns.at(1);
    expect(planned?.when).toBe('your move');
    const session = replying(true);
    session.entry.tiles.forEach(tile => {
      tile.turns = planned === undefined ? [] : [planned];
    });
    play(session, 0, 5.8);
    expect(inputOf(session)).toBe('');
    play(session, 5.9, 0.6);
    expect(inputOf(session)).not.toBe('');
  });

  it('waits while Claude works, and while the run is paused', () => {
    const working = replying(false);
    play(working, 0, 4);
    expect(inputOf(working)).toBe('');
    const held = replying(true);
    held.engine.paused = true;
    tickConversation(held, 0);
    tickConversation(held, 10);
    expect(inputOf(held)).toBe('');
  });

  it('is left out where the presenter types first, and their words are kept', () => {
    const session = replying(true);
    press(session, 'use a Map');
    play(session, 0, 4);
    expect(inputOf(session)).toBe('use a Map');
    expect(session.entry.tiles.at(0)?.turns).toStrictEqual([]);
  });

  it('gives way to a letter typed while it types itself', () => {
    const session = replying(true);
    play(session, 0, 2.5);
    expect(inputOf(session)).not.toBe('');
    press(session, 'n', {}, 2.6);
    play(session, 2.6, 3);
    expect(inputOf(session)).toBe('n');
  });

  it("gives way to the presenter's own words after esc", () => {
    const session = open('2');
    press(session, 'x');
    play(session, 0, 1);
    press(session, '', { escape: true }, 1);
    type(session, 'pick up issue 4');
    play(session, 1, 1);
    expect(entriesOf(session, 0).at(0)).toStrictEqual({ kind: 'prompt', text: 'pick up issue 4' });
  });

  it("leaves the keys to the presenter's own words while Claude works", () => {
    const session = replying(false);
    press(session, 'x');
    expect(inputOf(session)).toBe('x');
  });
});

describe('a plan in a tile', () => {
  it("ends Claude's turn, and the words typed next are the reply", () => {
    const session = open();
    const isYourMove = () => session.entry.chat.conversations.at(0)?.isYourMove;
    type(session, 'pick up issue 3 and create a plan for me to approve');
    play(session, 0, 1);
    expect(isYourMove()).toBe(false);
    play(session, 1, 40);
    expect(isYourMove()).toBe(true);
    expect(session.world.prompts()).toHaveLength(0);
    type(session, 'yes, go ahead');
    play(session, 41, 5);
    expect(isYourMove()).toBe(false);
  });
});

describe('a question in a tile', () => {
  it('is answered by a lone y', () => {
    const session = open();
    type(session, 'pick up issue 4 and get a draft PR open and do a self review');
    play(session, 0, 300);
    expect(session.world.prompts()).toHaveLength(1);
    press(session, 'y', {}, 301);
    play(session, 301, 1);
    expect(session.world.prompts()).toHaveLength(0);
    expect(
      entriesOf(session, 0).some(entry => entry.kind === 'question' && entry.answer === 'yes'),
    ).toBe(true);
  });
});

describe('a paused run', () => {
  const paused = (): ConversationSession => {
    const session = open();
    session.engine.paused = true;
    session.engine.halt = { pr: 11, reason: 'review posted on #11' };
    return session;
  };

  it('carries on at a space, where nothing is typed', () => {
    const session = paused();
    press(session, ' ');
    expect(session.engine.paused).toBe(false);
  });

  it('keeps the spaces of a sentence, and carries on once it is sent', () => {
    const session = paused();
    press(session, 'fix');
    press(session, ' ');
    press(session, 'ci');
    expect(session.entry.tiles.at(0)?.input).toBe('fix ci');
    expect(isWriting(session.entry)).toBe(true);
    resumeOnWords(session);
    expect(session.engine.paused).toBe(true);
    press(session, '', { return: true });
    resumeOnWords(session);
    expect(session.engine.paused).toBe(false);
    expect(session.engine.halt).toBeNull();
  });

  it('says why it stopped and the key that carries it on, which is enter over typed words', () => {
    const session = paused();

    const words = (): string =>
      drawConversation(session, {
        cols: 200,
        now: 0,
        profile: { agents: 'scripted', ci: 'simulated', github: 'simulated', name: 'dev' },
        rows: 58,
      })
        .cells.map(row => row.map(({ ch }) => ch).join(''))
        .join('\n');

    const foot = (): string | undefined => words().trimEnd().split('\n').at(-1);

    expect(foot()).toContain('⏸ PAUSED  review posted on #11 · space resume');
    press(session, 'fix ci');
    expect(foot()).toContain('⏸ PAUSED  review posted on #11 · ⏎ send and resume');
    expect(words()).not.toContain('space resume');
  });

  it('says it at the foot of every view alike', () => {
    const session = paused();
    const profile = {
      agents: 'scripted',
      ci: 'simulated',
      github: 'simulated',
      name: 'dev',
    } as const;
    const { engine } = session;
    const feet = [0, 1, 2].map(() => {
      const foot = (
        session.entry.isPanelView
          ? drawEngine(engine.run, { ...engine, cols: 213, form: null, profile, rows: 63 })
          : drawConversation(session, { cols: 213, now: 0, profile, rows: 63 })
      )
        .toPlain()
        .split('\n')
        .at(-1);
      press(session, '', { tab: true });
      return foot?.slice(0, 40);
    });
    expect(new Set(feet).size).toBe(1);
    expect(feet.at(0)).toContain('⏸ PAUSED  review posted on #11');
  });
});

describe('m in a tile', () => {
  it('opens the menu over an empty input, and is a letter in a sentence', () => {
    const session = open();
    expect(press(session, 'm')).toBe('menu');
    press(session, 'co');
    expect(press(session, 'm')).toBe('handled');
    expect(session.entry.tiles.at(0)?.input).toBe('com');
  });
});

describe('the key that types a rehearsed prompt', () => {
  const rowsOf = (session: ConversationSession, isKeyed: boolean): string =>
    drawConversation(session, {
      cols: 213,
      isKeyed,
      now: 0,
      profile: { agents: 'scripted', ci: 'simulated', github: 'simulated', name: 'dev' },
      rows: 63,
    }).toPlain();

  it('is named in each tile that has a prompt to type', () => {
    const rows = rowsOf(open('1'), true);
    expect(rows).toContain('press ⏎ and the next prompt types itself');
    expect(rows).toContain('press → then ⏎ and the next prompt types itself');
  });

  it('goes unsaid in a film, and where nothing is rehearsed', () => {
    expect(rowsOf(open('1'), false)).not.toContain('types itself');
    expect(rowsOf(open(), true)).not.toContain('types itself');
  });
});

describe('flipping between the views', () => {
  it('opens the panels on both developers, then the agents, then the same tile', () => {
    const session = open();
    press(session, '', { rightArrow: true });
    type(session, 'pick up issue 4');
    play(session, 0, 5);
    press(session, '', { tab: true });
    expect([session.entry.isPanelView, session.engine.desk.view]).toStrictEqual([true, 'panels']);
    expect(treeTab({ desk: session.engine.desk, state: session.engine.run.state })).toBe(2);
    press(session, '', { tab: true });
    expect([session.entry.isPanelView, session.engine.desk.view]).toStrictEqual([true, 'agents']);
    press(session, '', { tab: true });
    expect(session.entry.isPanelView).toBe(false);
    expect(session.entry.focus).toBe(1);
  });

  it('goes back a view on shift and tab', () => {
    const session = open();
    const shown = () => (session.entry.isPanelView ? session.engine.desk.view : 'tiles');
    const back = { shift: true, tab: true };
    expect(
      [back, back, back].map(key => {
        press(session, '', key);
        return shown();
      }),
    ).toStrictEqual(['agents', 'panels', 'tiles']);
  });

  it('picks a box with the arrows in the agents view, and follows again on f', () => {
    const session = open('1');
    play(session, 0, 30);
    press(session, '', { tab: true });
    press(session, '', { tab: true });
    const { desk } = session.engine;
    const left = { ...NoKey, leftArrow: true };
    expect(engineKey(session.engine, '', left, 213, 63)).toBe('handled');
    expect(desk.tree.follow).toBe(false);
    expect(session.engine.run.state.tree.nodes[desk.tree.cursor ?? '']).toBeDefined();
    expect(engineKey(session.engine, 'f', NoKey, 213, 63)).toBe('handled');
    expect(desk.tree.follow).toBe(true);
  });

  it('leaves the agents view on esc', () => {
    const session = open('1');
    press(session, '', { tab: true });
    press(session, '', { tab: true });
    expect(engineKey(session.engine, '', { ...NoKey, escape: true }, 213, 63)).toBe('out');
  });

  it('comes back to the developer picked in the panels', () => {
    const session = open();
    type(session, 'pick up issue 4');
    play(session, 0, 5);
    press(session, '', { tab: true });
    session.engine.desk.tabs = { ...session.engine.desk.tabs, tree: 1 };
    press(session, '', { tab: true });
    press(session, '', { tab: true });
    expect(session.entry.focus).toBe(1);
  });

  it('leaves every other key to the panels while they show', () => {
    const session = open();
    press(session, '', { tab: true });
    expect(press(session, 'x')).toBeNull();
  });
});

describe('the end of a film', () => {
  it('waits for the last pull request, however fast the run plays', () => {
    const session = open('1');
    session.engine.run = withSpeed(session.engine.run, 60);
    const present = createPresenter(session, { answerAfter: 1 });
    const isOver = createEnding(session);
    for (let now = 0; !isOver() && now < 600; now += 0.1) {
      present(now);
      session.engine.run = stepEngine(session.engine.run, 0.1);
      tickConversation(session, now);
    }
    expect(
      Object.values(session.engine.run.state.pullRequests).map(({ merged }) => merged),
    ).toStrictEqual([true, true, true]);
  });

  it('stops the run clock at the last thing that happened, until a developer types again', () => {
    const session = open('1');
    session.engine.run = withSpeed(session.engine.run, 60);
    const present = createPresenter(session, { answerAfter: 1 });
    const isOver = createEnding(session);
    let now = 0;
    for (; !isOver() && now < 600; now += 0.1) {
      present(now);
      session.engine.run = stepEngine(session.engine.run, 0.1);
      tickConversation(session, now);
    }
    play(session, now, 20);
    expect(engineRunClock(session.engine.run)).toBe(session.engine.run.entries.at(-1)?.logAt);
    expect(session.world.time - engineRunClock(session.engine.run)).toBeGreaterThan(1000);
    type(session, 'plan issue 3');
    play(session, now + 20, 1);
    expect(engineRunClock(session.engine.run)).toBe(session.world.time);
  });
});

describe('a question answered in a film', () => {
  it('shows yes in the tile before it is sent', () => {
    const session = open('1');
    session.engine.run = withSpeed(session.engine.run, 60);
    const present = createPresenter(session, { answerAfter: 1 });
    let shownAt: null | number = null;
    let sentAt: null | number = null;
    for (let now = 0; sentAt === null && now < 300; now += 0.05) {
      const isAnswered = present(now).some(({ kind }) => kind === 'answer');
      if (isAnswered) {
        sentAt = now;
      } else if (session.entry.tiles.some(({ input }) => input === 'yes')) {
        shownAt ??= now;
      }
      session.engine.run = stepEngine(session.engine.run, 0.05);
      tickConversation(session, now);
    }
    expect((sentAt ?? 0) - (shownAt ?? 0)).toBeGreaterThan(0.7);
    expect((sentAt ?? 0) - (shownAt ?? 0)).toBeLessThan(1.2);
  });

  it('is dropped where the run is held halfway through it, and typed again once it plays', () => {
    const session = open('1');
    session.engine.run = withSpeed(session.engine.run, 60);
    const answer = vi.spyOn(session.world, 'answer');
    const present = createPresenter(session, { answerAfter: 1 });
    let now = 0;

    const playUntil = (isThere: () => boolean): void => {
      while (!isThere() && now < 300) {
        present(now);
        if (!session.engine.paused) {
          session.engine.run = stepEngine(session.engine.run, 0.05);
        }
        tickConversation(session, now);
        now += 0.05;
      }
    };

    playUntil(() => session.entry.tiles.some(({ input }) => input === 'yes'));
    session.engine.paused = true;
    const until = now + 4;
    playUntil(() => now >= until);
    expect(session.entry.tiles.every(({ input }) => input === '')).toBe(true);
    expect(answer).not.toHaveBeenCalled();
    session.engine.paused = false;
    playUntil(() => answer.mock.calls.length > 0);
    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('answers each question once, though the run is held at every pause point', () => {
    const session = open('1');
    session.engine.run = withSpeed(session.engine.run, 60);
    const answer = vi.spyOn(session.world, 'answer');
    const present = createPresenter(session, { answerAfter: 1 });
    const isOver = createEnding(session);
    const told: string[] = [];
    let heldUntil: null | number = null;
    let holds = 0;
    for (let now = 0; !isOver() && now < 900; now += 0.1) {
      told.push(...present(now).map(({ detail }) => detail));
      if (heldUntil !== null && now >= heldUntil) {
        heldUntil = null;
        session.engine.paused = false;
      }
      if (!session.engine.paused) {
        session.engine.run = stepEngine(session.engine.run, 0.1);
      }
      tickConversation(session, now);
      tickView(session.engine, session.engine.run.state, session.engine.run.clock);
      if (session.engine.paused && heldUntil === null) {
        heldUntil = now + 4;
        holds += 1;
      }
    }
    expect(holds).toBeGreaterThan(0);
    const ids = answer.mock.calls.map(([id]) => id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).toHaveLength(new Set(ids).size);
    expect(told.filter(detail => detail.startsWith('yes: '))).toHaveLength(ids.length);
    expect(session.entry.tiles.every(({ input }) => input === '')).toBe(true);
  });
});

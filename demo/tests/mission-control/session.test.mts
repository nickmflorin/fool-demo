import { describe, expect, it } from 'vitest';

import type { ConversationSession } from '../../mission-control/src/entry/session.ts';

import { stepEngine, withSpeed } from '../../mission-control/src/engine.ts';
import { createEnding, createPresenter } from '../../mission-control/src/entry/presenter.ts';
import { loadPreset } from '../../mission-control/src/entry/presets.ts';
import {
  conversationKey,
  startConversation,
  tickConversation,
} from '../../mission-control/src/entry/session.ts';
import { NoKey } from '../../mission-control/src/keys.ts';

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

  it('opens no conversation where the agents are live', () => {
    expect(startConversation({ agents: 'live', name: 'live' }, null)).toBeNull();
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

  const replying = (isYourMove: boolean): string => {
    const session = open();
    session.entry.tiles.forEach(tile => {
      tile.turns = [reply];
    });
    session.entry.chat = {
      ...session.entry.chat,
      conversations: session.entry.chat.conversations.map(row => ({ ...row, isYourMove })),
    };
    press(session, 'x');
    play(session, 0, 1);
    return session.entry.tiles.at(0)?.input ?? '';
  };

  it('types itself once Claude has ended its turn', () => {
    const shown = replying(true);
    expect(shown).not.toBe('');
    expect(reply.prompt.startsWith(shown)).toBe(true);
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
    expect(replying(false)).toBe('x');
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

describe('m in a tile', () => {
  it('opens the menu over an empty input, and is a letter in a sentence', () => {
    const session = open();
    expect(press(session, 'm')).toBe('menu');
    press(session, 'co');
    expect(press(session, 'm')).toBe('handled');
    expect(session.entry.tiles.at(0)?.input).toBe('com');
  });
});

describe('flipping between the views', () => {
  it('opens the panels on the focused developer, and comes back to the same tile', () => {
    const session = open();
    press(session, '', { rightArrow: true });
    type(session, 'pick up issue 4');
    play(session, 0, 5);
    press(session, '', { tab: true });
    expect(session.entry.isPanelView).toBe(true);
    expect(
      session.engine.run.state.tree.developers.at(session.engine.desk.tabs.tree ?? -1)?.login,
    ).toBe('nicksfriend-ai');
    press(session, '', { tab: true });
    expect(session.entry.isPanelView).toBe(false);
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
});

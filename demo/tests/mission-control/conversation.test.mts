import { describe, expect, it } from 'vitest';

import type { Chat } from '../../mission-control/src/entry/conversation.ts';
import type { RunEvent } from '../../mission-control/src/events.ts';

import {
  foldChat,
  initialChat,
  openQuestions,
} from '../../mission-control/src/entry/conversation.ts';

type ChatEvent = Extract<RunEvent, { kind: `chat.${string}` }>;

type Body = ChatEvent extends infer Event
  ? Event extends ChatEvent
    ? Omit<Event, 'at' | 'seq' | 'source'>
    : never
  : never;

const timed = (bodies: readonly Body[]) =>
  bodies.map((body, seq) => ({
    displayAt: seq,
    event: { ...body, at: '', seq, source: 'sessions' } as RunEvent,
    logAt: seq * 10,
  }));

const Empty = initialChat([
  { id: 'nick', name: 'Nick' },
  { id: 'mate', name: 'Teammate' },
] as never);

const said = (bodies: readonly Body[]): Chat => foldChat(Empty, timed(bodies));

const entriesOf = (chat: Chat, login: string) =>
  chat.conversations.find(conversation => conversation.login === login)?.entries;

describe('a conversation folded from a run', () => {
  it("keeps each developer's lines in their own conversation", () => {
    const chat = said([
      { developer: 'nick', kind: 'chat.prompt', text: 'pick up issue 1' },
      { developer: 'mate', kind: 'chat.message', text: 'On it.' },
    ]);
    expect(entriesOf(chat, 'nick')).toStrictEqual([{ kind: 'prompt', text: 'pick up issue 1' }]);
    expect(entriesOf(chat, 'mate')).toStrictEqual([{ kind: 'message', text: 'On it.' }]);
  });

  it('updates a call in place when its result arrives', () => {
    const chat = said([
      { detail: 'reorder.mts', developer: 'nick', id: 'n1:1', kind: 'chat.tool', tool: 'Edit' },
      { developer: 'nick', kind: 'chat.message', text: 'Meanwhile.' },
      {
        detail: 'reorder.mts',
        developer: 'nick',
        id: 'n1:1',
        kind: 'chat.tool',
        result: '133 lines',
        tool: 'Edit',
      },
    ]);
    expect(entriesOf(chat, 'nick')).toStrictEqual([
      {
        detail: 'reorder.mts',
        id: 'n1:1',
        kind: 'tool',
        result: '133 lines',
        state: 'done',
        tool: 'Edit',
      },
      { kind: 'message', text: 'Meanwhile.' },
    ]);
  });

  it('takes in only the events it has not yet read', () => {
    const events = timed([
      { developer: 'nick', kind: 'chat.message', text: 'one' },
      { developer: 'nick', kind: 'chat.message', text: 'two' },
    ]);
    const halfway = foldChat(Empty, events.slice(0, 1));
    expect(foldChat(halfway, events)).toStrictEqual(foldChat(Empty, events));
  });

  it('holds a question open until its answer', () => {
    const question: Body = {
      developer: 'nick',
      id: 'q1',
      kind: 'chat.question',
      prompt: 'Approve the plan?',
    };
    const open = said([question]).conversations.flatMap(openQuestions);
    expect(open.map(({ id }) => id)).toStrictEqual(['q1']);
    const answered = said([
      question,
      { answer: 'yes', developer: 'nick', id: 'q1', kind: 'chat.answered' },
    ]);
    expect(answered.conversations.flatMap(openQuestions)).toStrictEqual([]);
  });

  it("is Claude's turn from a prompt until the run hands it back", () => {
    const prompt: Body = { developer: 'nick', kind: 'chat.prompt', text: 'plan issue 3' };
    const turnOf = (chat: Chat) => chat.conversations.at(0)?.isYourMove;
    expect(turnOf(said([prompt]))).toBe(false);
    expect(turnOf(said([prompt, { developer: 'nick', kind: 'chat.turn', state: 'yours' }]))).toBe(
      true,
    );
  });
});

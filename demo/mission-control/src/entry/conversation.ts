import type { ChatChoice, RunEvent } from '../events.ts';
import type { TimedEvent } from '../player.ts';

/**
 * Defines one entry of a developer's conversation with Claude.
 */
export type ChatEntry =
  | {
      answer: null | string;
      choices: readonly ChatChoice[];
      id: string;
      kind: 'question';
      prompt: string;
    }
  | {
      detail: string;
      id: string;
      kind: 'tool';
      result: null | string;
      state: 'done' | 'failed' | 'running';
      tool: string;
    }
  | { kind: 'message' | 'prompt'; text: string };

export type OpenQuestion = Extract<ChatEntry, { kind: 'question' }>;

/**
 * Defines everything one developer and Claude have said to each other.
 */
export interface Conversation {
  entries: readonly ChatEntry[];
  /**
   * Whether nothing of this developer's runs, so the next words are theirs.
   */
  isYourMove: boolean;
  login: string;
  /**
   * The place of the developer's color in the palette.
   */
  mark: number;
  name: string;
  /**
   * The run second of the last prompt, which the working line counts from.
   */
  promptedAt: null | number;
}

/**
 * Defines the conversations a run holds, and how many of its events they already carry.
 */
export interface Chat {
  conversations: readonly Conversation[];
  count: number;
}

export const initialChat = (
  developers: readonly { readonly id: string; readonly name: string }[],
): Chat => ({
  conversations: developers.map(({ id, name }, mark) => ({
    entries: [],
    isYourMove: true,
    login: id,
    mark,
    name,
    promptedAt: null,
  })),
  count: 0,
});

const AllChoices: readonly ChatChoice[] = ['y', 'a', 'n'];

type ChatEvent = Extract<RunEvent, { kind: `chat.${string}` }>;

const isChatEvent = (event: RunEvent): event is ChatEvent => event.kind.startsWith('chat.');

const withEntry = (entries: readonly ChatEntry[], event: ChatEvent): readonly ChatEntry[] => {
  switch (event.kind) {
    case 'chat.answered':
      return entries.map(entry =>
        entry.kind === 'question' && entry.id === event.id
          ? { ...entry, answer: event.answer }
          : entry,
      );
    case 'chat.message':
      return [...entries, { kind: 'message', text: event.text }];
    case 'chat.plan':
    case 'chat.turn':
      return entries;
    case 'chat.prompt':
      return [...entries, { kind: 'prompt', text: event.text }];
    case 'chat.question':
      return [
        ...entries,
        {
          answer: null,
          choices: event.choices ?? AllChoices,
          id: event.id,
          kind: 'question',
          prompt: event.prompt,
        },
      ];
    case 'chat.tool': {
      const index = entries.findIndex(entry => entry.kind === 'tool' && entry.id === event.id);
      const known = entries.at(index);
      const result = event.result ?? (index >= 0 && known?.kind === 'tool' ? known.result : null);
      const call: ChatEntry = {
        detail: event.detail,
        id: event.id,
        kind: 'tool',
        result,
        state: event.state ?? (result === null ? 'running' : 'done'),
        tool: event.tool,
      };
      return index < 0 ? [...entries, call] : entries.with(index, call);
    }
  }
};

/**
 * Says how an event moves the turn: a prompt hands it to Claude, and the run says when it is back.
 */
const turned = (
  event: ChatEvent,
  logAt: number,
): Partial<Pick<Conversation, 'isYourMove' | 'promptedAt'>> => {
  switch (event.kind) {
    case 'chat.answered':
    case 'chat.message':
    case 'chat.plan':
    case 'chat.question':
    case 'chat.tool':
      return {};
    case 'chat.prompt':
      return { isYourMove: false, promptedAt: logAt };
    case 'chat.turn':
      switch (event.state) {
        case 'working':
          return { isYourMove: false };
        case 'yours':
          return { isYourMove: true };
      }
  }
};

const said = (
  conversations: readonly Conversation[],
  { event, logAt }: TimedEvent,
): readonly Conversation[] => {
  if (!isChatEvent(event)) {
    return conversations;
  }
  return conversations.map(conversation =>
    conversation.login === event.developer
      ? {
          ...conversation,
          entries: withEntry(conversation.entries, event),
          ...turned(event, logAt),
        }
      : conversation,
  );
};

/**
 * Brings the conversations level with a run's events, from where they last stood.
 */
export const foldChat = (chat: Chat, events: readonly TimedEvent[]): Chat =>
  events.length === chat.count
    ? chat
    : {
        conversations: events.slice(chat.count).reduce(said, chat.conversations),
        count: events.length,
      };

/**
 * Returns the questions still waiting on the developer, the one to answer first at the front.
 */
export const openQuestions = (conversation: Conversation): readonly OpenQuestion[] =>
  conversation.entries.filter(
    (entry): entry is OpenQuestion => entry.kind === 'question' && entry.answer === null,
  );

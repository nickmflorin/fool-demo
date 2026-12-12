import type { World } from '../../../sim/types.mts';
import type { ChatChoice } from '../events.ts';
import type { TimedEvent } from '../player.ts';
import type { Chat, Conversation, OpenQuestion } from './conversation.ts';
import type { Preset, PresetTurn } from './presets.ts';
import type { Key } from 'ink';

import { foldChat, initialChat, openQuestions } from './conversation.ts';
import { promptSeconds, typedPart } from './typing.ts';

/**
 * Defines one developer's tile: what is in its input, where it is scrolled, and the rehearsed
 * prompts it has left.
 */
export interface Tile {
  /**
   * The character the cursor is before.
   */
  cursor: number;
  input: string;
  login: string;
  name: string;
  /**
   * The instant a rehearsed reply types itself, unless the presenter types first; null while no
   * reply is due.
   */
  replyAt: null | number;
  /**
   * The lines scrolled up from the newest.
   */
  scroll: number;
  /**
   * The instant a lone y, a or n answers the question, unless more is typed first.
   */
  sendAt: null | number;
  turns: readonly PresetTurn[];
  /**
   * The rehearsed prompt typing itself out, when it started, and whether it started by itself, as a
   * reply does.
   */
  typing: null | { isReply: boolean; since: number; turn: PresetTurn };
}

/**
 * Defines the entry view: one tile per developer, and which of the two views is on screen.
 */
export interface EntryHost {
  chat: Chat;
  focus: number;
  /**
   * What the developers have said to real agents that are not to start yet, or null where words go
   * straight to the world.
   */
  held: null | readonly { login: string; text: string }[];
  /**
   * Whether the panels are on screen in place of the tiles.
   */
  isPanelView: boolean;
  /**
   * The work tree's tab as the view flipped to the panels, so flipping back follows only a tab
   * picked there.
   */
  panelTab: null | number;
  preset: null | Preset;
  /**
   * How many requests and answers the developers have sent.
   */
  sent: number;
  tiles: Tile[];
}

/**
 * Defines the seconds a lone y, a or n stays in the input before it answers, so a sentence can
 * start with one.
 */
const AnswerSeconds = 0.6;

/**
 * Defines the seconds the presenter has to start a reply of their own before the rehearsed one
 * types itself, where the preset gives no delay.
 */
const ReplySeconds = 2;

export const focusedTile = (host: EntryHost): Tile | undefined => host.tiles[host.focus];

/**
 * Tells whether the presenter has words of their own in the tile in focus, so every key edits them.
 */
export const isWriting = (host: EntryHost): boolean => {
  const tile = focusedTile(host);
  return tile?.typing === null && tile.input !== '';
};

const conversationOf = (host: EntryHost, tile: Tile): Conversation | undefined =>
  host.chat.conversations.find(conversation => conversation.login === tile.login);

/**
 * Returns the question a tile's next answer goes to.
 */
export const questionFor = (host: EntryHost, tile: Tile): OpenQuestion | undefined => {
  const conversation = conversationOf(host, tile);
  return conversation === undefined ? undefined : openQuestions(conversation)[0];
};

/**
 * Returns the rehearsed prompt a tile would type at a key, or undefined where a reply comes next.
 */
export const nextPrompt = ({ turns }: Tile): PresetTurn | undefined => {
  const turn = turns.at(0);
  switch (turn?.when) {
    case undefined:
      return turn;
    case 'your move':
      return undefined;
  }
};

/**
 * Returns the rehearsed reply that is due in a tile, which is held back while Claude works.
 */
const nextReply = (host: EntryHost, tile: Tile): PresetTurn | undefined => {
  const turn = tile.turns.at(0);
  switch (turn?.when) {
    case undefined:
      return undefined;
    case 'your move':
      return conversationOf(host, tile)?.isYourMove === true &&
        questionFor(host, tile) === undefined
        ? turn
        : undefined;
  }
};

/**
 * Builds the entry view as the screen opens: a tile for each of the run's developers, and nothing
 * asked of them yet.
 *
 * @param {boolean} isHeld Whether the first words wait for the presenter to let real agents start.
 */
export const createEntry = (world: World, preset: null | Preset, isHeld = false): EntryHost => ({
  chat: initialChat(world.developers),
  focus: 0,
  held: isHeld ? [] : null,
  isPanelView: false,
  panelTab: null,
  preset,
  sent: 0,
  tiles: world.developers.map(({ id, name }) => ({
    cursor: 0,
    input: '',
    login: id,
    name,
    replyAt: null,
    scroll: 0,
    sendAt: null,
    turns: preset?.developers.find(developer => developer.name === name)?.turns ?? [],
    typing: null,
  })),
});

export const focusDeveloper = (host: EntryHost, login: string): void => {
  const index = host.tiles.findIndex(tile => tile.login === login);
  if (index >= 0) {
    host.focus = index;
  }
};

const Answers: ReadonlyMap<string, { choice: 'always' | 'no' | 'once'; key: ChatChoice }> = new Map(
  [
    ['a', { choice: 'always', key: 'a' }],
    ['always', { choice: 'always', key: 'a' }],
    ['n', { choice: 'no', key: 'n' }],
    ['no', { choice: 'no', key: 'n' }],
    ['y', { choice: 'once', key: 'y' }],
    ['yes', { choice: 'once', key: 'y' }],
  ],
);

const clear = (tile: Tile): void => {
  tile.cursor = 0;
  tile.input = '';
  tile.sendAt = null;
};

const say = (host: EntryHost, world: World, login: string, text: string): void => {
  if (host.held === null) {
    world.say(login, text);
  } else {
    host.held = [...host.held, { login, text }];
  }
};

/**
 * Lets the agents start on the words held back for them, and on every later one at once.
 */
export const releaseWords = (host: EntryHost, world: World): void => {
  const held = host.held ?? [];
  host.held = null;
  for (const { login, text } of held) {
    world.say(login, text);
  }
};

/**
 * Puts the words held back from the agents in their tiles' inputs again, unsent.
 */
export const returnWords = (host: EntryHost): void => {
  const held = host.held ?? [];
  host.held = [];
  host.sent -= held.length;
  for (const tile of host.tiles) {
    const words = held.filter(({ login }) => login === tile.login).map(({ text }) => text);
    if (words.length > 0) {
      tile.input = words.join(' ');
      tile.cursor = Array.from(tile.input).length;
    }
  }
};

/**
 * Sends what a tile holds: an answer where a question waits, and otherwise a new request.
 */
const send = (host: EntryHost, world: World, tile: Tile): void => {
  const text = tile.input.trim();
  clear(tile);
  tile.scroll = 0;
  if (text === '') {
    return;
  }
  host.sent += 1;
  const question = questionFor(host, tile);
  if (question === undefined) {
    say(host, world, tile.login, text);
    return;
  }
  const answer = Answers.get(text.toLowerCase());
  if (answer !== undefined && question.choices.includes(answer.key)) {
    world.answer(question.id, answer.choice);
  } else {
    world.answer(question.id, 'no', text);
  }
};

const finishTyping = (host: EntryHost, world: World, tile: Tile): void => {
  const typing = tile.typing;
  if (typing === null) {
    return;
  }
  tile.typing = null;
  tile.turns = tile.turns.slice(1);
  clear(tile);
  tile.scroll = 0;
  host.sent += 1;
  say(host, world, tile.login, typing.turn.prompt);
};

/**
 * Leaves the next rehearsed prompt out, for words of the presenter's own.
 */
const dropTurn = (tile: Tile): void => {
  tile.replyAt = null;
  tile.turns = tile.turns.slice(1);
  tile.typing = null;
};

/**
 * Starts a rehearsed reply once it has been the presenter's move for long enough with nothing
 * typed, or leaves it out where they are writing their own.
 */
const tickReply = (host: EntryHost, tile: Tile, now: number, isHeld: boolean): void => {
  const turn = nextReply(host, tile);
  if (turn === undefined || isHeld) {
    tile.replyAt = null;
  } else if (tile.input === '') {
    tile.replyAt ??= now + (turn.delay ?? ReplySeconds);
    if (now >= tile.replyAt) {
      tile.replyAt = null;
      tile.typing = { isReply: true, since: now, turn };
    }
  } else {
    dropTurn(tile);
  }
};

/**
 * Moves the entry view on to `now`: the conversations take in the run's new events, and each prompt
 * typing itself out gains its next letters, then is sent. No rehearsed reply starts while the run
 * is held.
 */
export const tickEntry = (
  host: EntryHost,
  world: World,
  events: readonly TimedEvent[],
  now: number,
  isHeld: boolean,
): void => {
  host.chat = foldChat(host.chat, events);
  for (const tile of host.tiles) {
    if (tile.typing !== null) {
      const { since, turn } = tile.typing;
      tile.input = typedPart(turn.prompt, now - since);
      tile.cursor = Array.from(tile.input).length;
      if (now - since >= promptSeconds(turn.prompt)) {
        finishTyping(host, world, tile);
      }
    } else if (tile.sendAt !== null && now >= tile.sendAt) {
      send(host, world, tile);
    } else {
      tickReply(host, tile, now, isHeld);
    }
  }
};

const insert = (tile: Tile, text: string): void => {
  const characters = Array.from(tile.input);
  const added = Array.from(text);
  tile.input = [
    ...characters.slice(0, tile.cursor),
    ...added,
    ...characters.slice(tile.cursor),
  ].join('');
  tile.cursor += added.length;
};

const editKey = (host: EntryHost, world: World, tile: Tile, input: string, key: Key): void => {
  const characters = Array.from(tile.input);
  if (key.return) {
    send(host, world, tile);
  } else if (key.escape || (key.ctrl && input === 'u')) {
    clear(tile);
  } else if (key.leftArrow) {
    tile.cursor = Math.max(0, tile.cursor - 1);
  } else if (key.rightArrow) {
    tile.cursor = Math.min(characters.length, tile.cursor + 1);
  } else if (key.ctrl && input === 'a') {
    tile.cursor = 0;
  } else if (key.ctrl && input === 'e') {
    tile.cursor = characters.length;
  } else if (key.backspace || key.delete) {
    if (tile.cursor > 0) {
      tile.input = characters.toSpliced(tile.cursor - 1, 1).join('');
      tile.cursor -= 1;
    }
  }
};

/**
 * Defines the keys left to the run's speed while the input is empty, as the panels read them.
 */
const SpeedKeys: ReadonlySet<string> = new Set(['+', '-', '=', '_']);

/**
 * Defines what a key asked for that the entry view leaves to the screen around it.
 */
export type EntryMove = 'handled' | 'help' | 'menu' | 'speed';

const printable = (input: string, key: Key): string =>
  key.ctrl || key.meta || key.escape || key.return || key.tab
    ? ''
    : Array.from(input.replace(/[\r\n\t]+/g, ' '))
        .filter(character => character >= ' ' && character !== '\x7f')
        .join('');

/**
 * Handles one key in the entry view. With words in the input every key edits them; with none, the
 * arrows, + - m and ? act on the screen, and any other key starts the tile's next rehearsed prompt
 * or the presenter's own. A rehearsed reply starts by itself, and a letter typed first replaces it.
 *
 * @param {number} page The lines of conversation a tile shows, which Page Up and Page Down move by.
 */
export const entryKey = (
  host: EntryHost,
  world: World,
  input: string,
  key: Key,
  now: number,
  page: number,
): EntryMove => {
  const tile = focusedTile(host);
  if (tile === undefined) {
    return 'handled';
  }
  const scrolled = key.upArrow
    ? 1
    : key.downArrow
      ? -1
      : key.pageUp
        ? page
        : key.pageDown
          ? -page
          : 0;
  if (scrolled !== 0) {
    tile.scroll = Math.max(0, tile.scroll + scrolled);
    return 'handled';
  }
  const empty = tile.input === '' && tile.typing === null;
  if ((empty || tile.typing !== null) && (key.leftArrow || key.rightArrow)) {
    /* An arrow stops at the last tile, so a presenter who presses ← to be sure of the left one
       never answers as the developer on the right. */
    host.focus = Math.max(
      0,
      Math.min(host.tiles.length - 1, host.focus + (key.leftArrow ? -1 : 1)),
    );
    return 'handled';
  }
  const text = printable(input, key);
  if (tile.typing !== null) {
    if (SpeedKeys.has(input)) {
      return 'speed';
    }
    if (key.return) {
      finishTyping(host, world, tile);
    } else if (key.escape) {
      /* The presenter has words of their own, and a rehearsed reply would answer the prompt they
         replaced, so the rest of the script goes too. */
      tile.typing = null;
      tile.turns = [];
      clear(tile);
    } else if (tile.typing.isReply && text.trim() !== '') {
      dropTurn(tile);
      clear(tile);
      insert(tile, text.trimStart());
    }
    /* Any other key is the presenter's hands on the keyboard while the prompt types itself. A
       reply is different: it started on its own, so a letter takes it over. */
    return 'handled';
  }
  if (!empty) {
    tile.sendAt = null;
    if (text === '' || key.backspace || key.delete) {
      editKey(host, world, tile, input, key);
    } else {
      insert(tile, text);
    }
    return 'handled';
  }
  if (input === '?') {
    return 'help';
  }
  if (input === 'm') {
    return 'menu';
  }
  if (SpeedKeys.has(input)) {
    return 'speed';
  }
  const question = questionFor(host, tile);
  const reply = nextReply(host, tile);
  const turn = key.return ? (nextPrompt(tile) ?? reply) : nextPrompt(tile);
  if (question === undefined && turn !== undefined && (text !== '' || key.return)) {
    tile.typing = { isReply: turn === reply, since: now, turn };
    return 'handled';
  }
  if (text.trim() === '') {
    return 'handled';
  }
  if (reply !== undefined) {
    dropTurn(tile);
  }
  insert(tile, text.trimStart());
  if (question?.choices.some(choice => choice === text.toLowerCase()) === true) {
    tile.sendAt = now + AnswerSeconds;
  }
  return 'handled';
};

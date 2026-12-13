import type { EngineHost } from '../host.ts';
import type { MouseEvent } from '../mouse.ts';
import type { RunProfile } from '../profiles.ts';
import type { EntryHost, EntryMove } from './host.ts';
import type { Preset } from './presets.ts';
import type { LiveWorld } from '../../../live/world.mts';
import type { World } from '../../../sim/types.mts';
import type { ProfileBadge } from '../render/context.ts';
import type { Grid, HitAction } from '../render/grid.ts';
import type { KeyHint } from '../render/nav.ts';
import type { Key } from 'ink';

import { engineBadge, startProfileRun } from '../engine.ts';
import { initialForm } from '../render/action.ts';
import { initialDesk } from '../render/context.ts';
import { renderEntry } from '../render/entry.ts';
import { treeDeveloper, treeTab } from '../render/tree.ts';

import { createEntry, entryKey, focusDeveloper, isWriting, tickEntry } from './host.ts';
import { fillPrompts } from './presets.ts';

/**
 * Defines how many run seconds a conversation's run moves per second on screen as it opens.
 */
export const ConversationSpeed = 6;

/**
 * Defines how many lines of a conversation one notch of the wheel scrolls.
 */
const WheelLines = 3;

/**
 * Defines a run driven from the entry view: the engine run the panels show, the tiles, and the
 * world both act on.
 */
export interface ConversationSession {
  engine: EngineHost;
  entry: EntryHost;
  /**
   * How many of the developers' messages the run has carried on from.
   */
  heard: number;
  /**
   * The world of real agents the run is on, or null where the engine plays them.
   */
  live: LiveWorld | null;
  /**
   * The profile the run was started under.
   */
  profile: string;
  world: World;
}

/**
 * Starts an engine run on a desk of its own, as the screen first shows it.
 */
export const startEngine = (
  profile: Pick<RunProfile, 'engine' | 'name'>,
  options: Parameters<typeof startProfileRun>[1],
  make?: Parameters<typeof startProfileRun>[2],
): EngineHost => ({
  desk: initialDesk(),
  focused: false,
  form: initialForm(),
  formOpen: false,
  halt: null,
  paused: false,
  run: startProfileRun(profile, options, make),
  seenPause: -1,
  selected: null,
});

/**
 * Returns what the prompts call a developer: the login their tile and their pull requests show.
 *
 * @param {number} seat The developer's place, the presenter first and the teammate second.
 */
const promptName = ({ developers }: Pick<World, 'developers'>, seat: number): string => {
  const developer = developers.at(seat);
  if (developer === undefined) {
    throw new Error('A preset needs two developers.');
  }
  return `@${developer.id}`;
};

const converse = (
  engine: EngineHost,
  profile: string,
  preset: null | Preset,
  live: LiveWorld | null,
): ConversationSession => {
  const { world } = engine.run;
  return {
    engine,
    entry: createEntry(
      world,
      preset === null
        ? null
        : fillPrompts(
            preset,
            world.developers.flatMap(({ id }) =>
              world
                .available(id)
                .issues.flatMap(({ key, number }) => (key === null ? [] : [{ key, number }])),
            ),
            { presenter: promptName(world, 0), teammate: promptName(world, 1) },
          ),
      live !== null,
    ),
    heard: 0,
    live,
    profile,
    world,
  };
};

/**
 * Opens a run with both developers present and nothing asked of them yet, or returns null where the
 * profile's agents are live, which open on a world of their own.
 */
export const startConversation = (
  profile: Pick<RunProfile, 'agents' | 'engine' | 'name'>,
  preset: null | Preset,
): ConversationSession | null => {
  switch (profile.agents) {
    case 'live':
      return null;
    case 'scripted':
      return converse(
        startEngine(profile, {
          mode: 'manual',
          scenario: 'conversation',
          seed: preset?.seed,
          speed: ConversationSpeed,
        }),
        profile.name,
        preset,
        null,
      );
  }
};

/**
 * Opens the same two conversations on a world of real agents, which move at their own speed. The
 * first words a developer sends wait until the presenter lets the agents start.
 */
export const startLiveConversation = (
  profile: Pick<RunProfile, 'engine' | 'name'>,
  preset: null | Preset,
  world: LiveWorld,
): ConversationSession =>
  converse(
    startEngine(
      profile,
      { isRealTime: true, mode: 'manual', scenario: 'conversation', speed: 1 },
      () => world,
    ),
    profile.name,
    preset,
    world,
  );

/**
 * Goes back to the tiles from either view of the run, with the developer focused there in focus.
 */
export const showTiles = ({
  engine: { desk, run },
  entry,
}: Pick<ConversationSession, 'engine' | 'entry'>): void => {
  const login =
    (desk.tabs.tree ?? null) === entry.panelTab
      ? null
      : treeDeveloper(run.state, treeTab({ desk, state: run.state }));
  if (login !== null) {
    focusDeveloper(entry, login);
  }
  entry.isPanelView = false;
  desk.view = 'panels';
};

/**
 * Flips to the next view: the tiles, the panels, the agents, and the tiles again. The developer
 * focused in the tiles is focused in the panels.
 */
export const flipView = ({
  engine,
  entry,
}: Pick<ConversationSession, 'engine' | 'entry'>): void => {
  if (entry.isPanelView) {
    switch (engine.desk.view) {
      case 'agents':
        showTiles({ engine, entry });
        return;
      case 'panels':
        engine.desk.level = 'grid';
        engine.desk.view = 'agents';
        return;
    }
  }
  const login = entry.tiles.at(entry.focus)?.login;
  const tab = engine.run.state.tree.developers.findIndex(developer => developer.login === login);
  if (tab >= 0) {
    engine.desk.tabs = { ...engine.desk.tabs, tree: tab };
  }
  entry.panelTab = engine.desk.tabs.tree ?? null;
  entry.isPanelView = true;
};

const carryOn = (engine: EngineHost): void => {
  engine.paused = false;
  engine.halt = null;
};

/**
 * Carries a paused run on once a developer has sent something, so their words are answered.
 */
export const resumeOnWords = (session: ConversationSession): void => {
  if (session.entry.sent !== session.heard) {
    session.heard = session.entry.sent;
    carryOn(session.engine);
  }
};

/**
 * Takes a key while the conversations are open: tab flips the view, and the tiles take the rest
 * while they show. Returns what is left for the screen around it, or null where the panels show and
 * take the key themselves.
 */
export const conversationKey = (
  session: ConversationSession,
  input: string,
  key: Key,
  now: number,
  page: number,
): EntryMove | null => {
  if (key.tab && !key.shift) {
    flipView(session);
    return 'handled';
  }
  if (session.entry.isPanelView) {
    return null;
  }
  if (session.engine.paused && input === ' ' && !isWriting(session.entry)) {
    carryOn(session.engine);
    return 'handled';
  }
  return entryKey(session.entry, session.world, input, key, now, page);
};

/**
 * Takes the mouse over the tiles: a click picks a developer or flips the view, and the wheel
 * scrolls the conversation under it.
 */
export const conversationMouse = (
  session: ConversationSession,
  event: MouseEvent,
  action: HitAction | undefined,
): void => {
  switch (event.kind) {
    case 'down':
      if (event.button === 0 && action?.kind === 'developer') {
        focusDeveloper(session.entry, action.login);
      } else if (event.button === 0 && action?.kind === 'flip-view') {
        flipView(session);
      }
      return;
    case 'move':
    case 'up':
      return;
    case 'wheel': {
      const login = action?.kind === 'developer' ? action.login : null;
      const tile = session.entry.tiles.find(entry => entry.login === login);
      if (tile !== undefined) {
        tile.scroll = Math.max(0, tile.scroll - event.button * WheelLines);
      }
    }
  }
};

/**
 * Moves the tiles on to this moment, once the run's own step has played.
 */
export const tickConversation = (
  { engine, entry, world }: ConversationSession,
  now: number,
  isMenuOpen = false,
): void => {
  tickEntry(entry, world, engine.run.entries, now, engine.paused || isMenuOpen);
};

/**
 * Returns why a run is paused and the key that resumes it: space edits the words of a presenter who
 * is writing, and sending them resumes the run instead.
 */
const stopWords = ({ halt, run }: EngineHost, isBusy: boolean): string =>
  run.isRealTime
    ? `screen held, the agents carry on · ${isBusy ? '⏎ sends and follows' : 'space follows'}`
    : `paused${halt === null ? '' : `: ${halt.reason}`} · ` +
      (isBusy ? '⏎ sends and resumes' : 'space resumes');

/**
 * Draws the tiles of a run, whose panels are drawn as any engine run's are.
 */
export const drawConversation = (
  { engine, entry, live }: Pick<ConversationSession, 'engine' | 'entry' | 'live'>,
  size: { cols: number; now: number; profile: ProfileBadge; rows: number },
): Grid =>
  renderEntry({
    ...size,
    host: entry,
    isRealTime: engine.run.isRealTime,
    previousSpeed: engine.run.previousSpeed,
    problem: live?.problem ?? null,
    profile: engineBadge(size.profile, engine.run),
    runClock: engine.run.world.time,
    speed: engine.run.speed,
    state: engine.run.state,
    stopped: engine.paused ? stopWords(engine, isWriting(entry)) : null,
  });

/**
 * Returns the entry view's keys, as the list of keys shows them; real agents have no speed to set.
 */
export const entryHelp = (isRealTime: boolean): { keys: KeyHint[]; title: string } => ({
  keys: [
    ['type', 'ask Claude for something, as the developer in focus'],
    ['⏎', 'send it'],
    ['y a n', 'answer a ⏸ question: yes, always or no; or type a reply'],
    ['← →', 'the developer on the left or the right, while the input is empty'],
    ['↑ ↓', 'scroll the conversation; PgUp and PgDn by the page'],
    ...(isRealTime ? [] : [['+ -', 'run faster or slower'] as const]),
    ['esc', 'clear the input; while a prompt types itself, drop the script for your own words'],
    ['space', 'carry on, while the run is paused; sending something does too'],
    ['tab', 'the panels: what the conversations set off; again for the agents, as a flowchart'],
    ['m', 'the menu: start over, seed, reset, mode, mouse and quit'],
    ['ctrl+c', 'quit'],
  ],
  title: 'developers',
});

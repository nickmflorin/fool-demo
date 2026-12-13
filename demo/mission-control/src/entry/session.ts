import type { EngineHost } from '../host.ts';
import type { MouseEvent } from '../mouse.ts';
import type { RunProfile } from '../profiles.ts';
import type { EntryHost, EntryMove } from './host.ts';
import type { Preset } from './presets.ts';
import type { LiveWorld } from '../../../live/world.mts';
import type { World } from '../../../sim/types.mts';
import type { ProfileBadge } from '../render/context.ts';
import type { Stop } from '../render/entry.ts';
import type { Grid, HitAction } from '../render/grid.ts';
import type { KeyHint } from '../render/nav.ts';
import type { Key } from 'ink';

import { engineBadge, engineRunClock, startProfileRun, takesSpeed } from '../engine.ts';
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
 * Opens the conversations of a recorded run, which the world given plays from its log.
 *
 * @param {boolean} isRealTime Whether the run was one of real agents, so it looks as theirs does.
 */
export const startReplay = (
  profile: Pick<RunProfile, 'engine' | 'name'>,
  { isRealTime, speed }: { isRealTime: boolean; speed: number },
  make: () => World,
): ConversationSession =>
  converse(
    startEngine(
      profile,
      { isRealTime, isReplay: true, mode: 'manual', scenario: 'conversation', speed },
      make,
    ),
    profile.name,
    null,
    null,
  );

/**
 * Goes back to the tiles from either view of the run. A developer picked in the panels is the one
 * focused there.
 */
export const showTiles = ({
  engine: { desk, run },
  entry,
}: Pick<ConversationSession, 'engine' | 'entry'>): void => {
  const login = treeDeveloper(run.state, treeTab({ desk, state: run.state }));
  if (login !== null) {
    focusDeveloper(entry, login);
  }
  entry.isPanelView = false;
};

/**
 * Defines the three views in the order tab goes through them.
 */
const Views = ['tiles', 'panels', 'agents'] as const;

/**
 * Flips to the next view, or the one before it: the tiles, the panels, the agents, and the tiles
 * again. Both views of the run open on every developer at once.
 */
export const flipView = (
  { engine, entry }: Pick<ConversationSession, 'engine' | 'entry'>,
  step: -1 | 1 = 1,
): void => {
  const next =
    Views.at(
      (Views.indexOf(entry.isPanelView ? engine.desk.view : 'tiles') + step) % Views.length,
    ) ?? 'tiles';
  switch (next) {
    case 'agents':
    case 'panels':
      if (!entry.isPanelView) {
        engine.desk.tabs = { ...engine.desk.tabs, tree: undefined };
      }
      engine.desk.level = 'grid';
      engine.desk.view = next;
      entry.isPanelView = true;
      return;
    case 'tiles':
      showTiles({ engine, entry });
  }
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
 * Takes a key while the conversations are open: tab flips the view, and shift and tab flips it
 * back, and the tiles take the rest while they show. Returns what is left for the screen around it,
 * or null where the panels show and take the key themselves.
 */
export const conversationKey = (
  session: ConversationSession,
  input: string,
  key: Key,
  now: number,
  page: number,
): EntryMove | null => {
  if (key.tab) {
    flipView(session, key.shift ? -1 : 1);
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
const stopOf = ({ halt, run }: EngineHost, isBusy: boolean): Stop =>
  takesSpeed(run)
    ? {
        key: isBusy ? ['⏎', 'send and resume'] : ['space', 'resume'],
        label: 'PAUSED',
        reason: halt?.reason ?? null,
      }
    : {
        key: isBusy ? ['⏎', 'send and follow'] : ['space', 'follow'],
        label: 'HELD',
        reason: 'the agents carry on',
      };

/**
 * Draws the tiles of a run, whose panels are drawn as any engine run's are.
 */
export const drawConversation = (
  { engine, entry, live }: Pick<ConversationSession, 'engine' | 'entry' | 'live'>,
  size: { cols: number; isKeyed?: boolean; now: number; profile: ProfileBadge; rows: number },
): Grid =>
  renderEntry({
    ...size,
    hasSpeed: takesSpeed(engine.run),
    host: entry,
    isRealTime: engine.run.isRealTime,
    previousSpeed: engine.run.previousSpeed,
    problem: live?.problem ?? null,
    profile: engineBadge(size.profile, engine.run),
    runClock: engineRunClock(engine.run),
    speed: engine.run.speed,
    state: engine.run.state,
    stopped: engine.paused ? stopOf(engine, isWriting(entry)) : null,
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
    [
      'tab',
      'the diagnostics: what the conversations set off; again for the agents, as a flowchart',
    ],
    ['⇧tab', 'the agents; again for the diagnostics'],
    ['m', 'the menu: start over, seed, reset, mode, mouse and quit'],
    ['ctrl+c', 'quit'],
  ],
  title: 'developers',
});

import { spawn } from 'node:child_process';
import React, { useEffect, useRef, useState } from 'react';

import { Box, Text, useApp, useInput } from 'ink';

import type { Command, ScenarioControl, StatusLine } from './control/contract.ts';
import type { LiveRuns, Recording } from './control/real.ts';
import type { ControlRun } from './control/state.ts';
import type { Preset } from './entry/presets.ts';
import type { ConversationSession } from './entry/session.ts';
import type { EngineHost, Halting } from './host.ts';
import type { LiveRun } from './live.ts';
import type { MenuAction, MenuQuestion } from './menu.ts';
import type { MouseEvent } from './mouse.ts';
import type { TimelineOptions } from './player.ts';
import type { ProfileStore, RunProfile } from './profiles.ts';
import type { Desk, PanelId, ProfileBadge } from './render/context.ts';
import type { ControlPhase } from './render/control.ts';
import type { Grid, Segment } from './render/grid.ts';
import type { DeskMove } from './render/nav.ts';
import type { Scenario } from './scenarios.ts';
import type { Screen } from './screen.ts';
import type { Show } from './segments.ts';
import type { BoardState } from './state.ts';
import type { Key } from 'ink';

import { crashMessage } from './control/real.ts';
import { applyLine, startRun } from './control/state.ts';
import { drawEngine, engineRepo, stepEngine } from './engine.ts';
import {
  conversationKey,
  conversationMouse,
  drawConversation,
  EntryHelp,
  flipView,
  resumeOnWords,
  startConversation,
  startEngine,
  tickConversation,
} from './entry/session.ts';
import { engineKey as hostEngineKey, tickView } from './host.ts';
import { NoKey } from './keys.ts';
import { drawLive, liveNow, LogTail, pollLive, startLive } from './live.ts';
import { menuItems, menuQuestion, nextMode } from './menu.ts';
import { lastIndexAtOrBefore } from './player.ts';
import { drawHelp, drawHover } from './render/chrome.ts';
import { initialDesk } from './render/context.ts';
import { planIsEmpty, renderControl } from './render/control.ts';
import { panelTabs } from './render/desk.ts';
import { drawMenu } from './render/menu.ts';
import { deskHelp, deskKey } from './render/nav.ts';
import { loadShow } from './screens.ts';
import { locate } from './segments.ts';
import { drawShow } from './show.ts';
import { foldEntries, initialState } from './state.ts';

export interface AppProps {
  columns: null | number;
  control: ScenarioControl;
  /**
   * The one run to open on and quit after, as `replay` and `engine` name it.
   */
  direct: null | Scenario;
  /**
   * Set to open straight on the live screen, as `live <file>` does. Leaving it then quits.
   */
  directLive: boolean;
  /**
   * The log "Watch a live run" follows until the recorder names its own.
   */
  liveFile: string;
  /**
   * Starts and finds the runs live agents record; null under the stand-in, or when the command line
   * named the log.
   */
  liveRuns: LiveRuns | null;
  /**
   * Where the mouse reports arrive, when the terminal sends them; null leaves the mouse off.
   */
  mouse: null | { handle: (event: MouseEvent) => void };
  /**
   * What each developer says in a rehearsed run, where the command line named one.
   */
  preset: null | Preset;
  /**
   * The run profiles, read and switched from the menu.
   */
  profiles: ProfileStore;
  rows: null | number;
  /**
   * The terminal the frames are painted on; null renders through Ink, as a test does.
   */
  screen: null | Screen;
  timeline: TimelineOptions;
}

interface Player extends Halting {
  at: number;
  desk: Desk;
  focused: boolean;
  fold: { count: number; state: BoardState };
  paused: boolean;
  selected: null | string;
  show: Show;
  speed: number;
}

interface Watcher extends Halting {
  desk: Desk;
  focused: boolean;
  held: number;
  lastPoll: number;
  paused: boolean;
  run: LiveRun;
  selected: null | string;
  tail: LogTail;
}

const LivePollMs = 150;

const newWatcher = (file: string): Watcher => ({
  desk: initialDesk(),
  focused: false,
  halt: null,
  held: 0,
  lastPoll: 0,
  paused: false,
  run: startLive(file),
  seenPause: -1,
  selected: null,
  tail: new LogTail(file),
});

interface Model {
  checking: boolean;
  /**
   * The last left click, to tell a double-click.
   */
  click: null | { at: number; key: string };
  command: 'reset' | 'seed';
  /**
   * The run driven from the developers' conversations, whose engine is the one on screen.
   */
  conversation: ConversationSession | null;
  endedAt: null | number;
  engine: EngineHost | null;
  error: string;
  /**
   * The last frame drawn, whose targets a click is matched against.
   */
  grid: Grid | null;
  handle: null | { cancel: () => void };
  /**
   * Set while the list of keys is open over the run or live screen.
   */
  help: boolean;
  /**
   * The line over the list of keys when a key that does nothing opened it.
   */
  helpNote: null | string;
  /**
   * The cell under the pointer.
   */
  hover: null | { x: number; y: number };
  /**
   * The key last pressed on the seed or reset screen that does nothing there.
   */
  idleKey: null | string;
  last: number;
  /**
   * When the live screen last asked whether a run is recording, while it waits for one.
   */
  liveAskedAt: number;
  /**
   * The live screen found nothing recording, and waits for a run to start.
   */
  liveIdle: boolean;
  /**
   * The menu, while it is open over the screen.
   */
  menu: MenuState | null;
  /**
   * Whether the terminal reports the mouse; `m` turns it off so the terminal can select text.
   */
  mouse: boolean;
  openedAt: number;
  phase: ControlPhase;
  player: null | Player;
  /**
   * The active run profile, read again whenever it changes.
   */
  profile: RunProfile;
  /**
   * The run of live agents this screen started, until it ends or is stopped.
   */
  recording: null | Recording;
  run: ControlRun;
  screen: 'control' | 'engine' | 'live' | 'run';
  /**
   * When the seek chip goes away.
   */
  seekUntil: number;
  status: null | StatusLine;
  /**
   * Why the last status read failed, shown in place of a stale answer.
   */
  statusError: string;
  /**
   * Set while the presenter is asked whether to stop a seed or reset partway.
   */
  stopping: boolean;
  /**
   * Set while the presenter is asked whether to stop the recording run.
   */
  stoppingRun: boolean;
  /**
   * The screen a seed or reset was started from, and goes back to.
   */
  under: 'engine' | 'live';
  watcher: null | Watcher;
}

/**
 * Defines the open menu.
 */
interface MenuState {
  index: number;
  /**
   * Whether an m typed over the tiles opened it, so a word that starts with one can be typed on.
   */
  isTyped: boolean;
  note: string;
  /**
   * What the menu is asking before a line acts, in place of its lines.
   */
  question: MenuQuestion | null;
}

/**
 * Milliseconds between two clicks that make a double-click.
 */
const DoubleClickMs = 400;

/**
 * Defines the milliseconds between two questions to the recorder while the live screen waits for a
 * run to start.
 */
const LiveAskMs = 3000;

const SeekSeconds = 5;
/**
 * Milliseconds the ⏪/⏩ chip stays after a seek.
 */
const SeekChipMs = 1200;

const Speeds = [0.5, 1, 2, 3, 5, 8];

/**
 * Defines the command that opens a link in the default browser, where it is not `xdg-open`.
 */
const Openers: Partial<Record<NodeJS.Platform, string>> = { darwin: 'open' };

/**
 * Defines the list of keys each screen shows, by what it is drawn from.
 */
const HelpSources = {
  control: 'log',
  engine: 'engine',
  live: 'live',
  run: 'log',
} as const satisfies Record<Model['screen'], Parameters<typeof deskHelp>[1]>;

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const Line = ({ segments }: { segments: Segment[] }) => (
  <Text wrap='truncate'>
    {segments.map((segment, index) => (
      <Text
        backgroundColor={segment.bg}
        bold={segment.bold}
        color={segment.fg}
        key={index}
        strikethrough={segment.strike}
      >
        {segment.text}
      </Text>
    ))}
  </Text>
);

const newPlayer = (scenario: Scenario, timeline: TimelineOptions): Player => ({
  at: 0,
  desk: initialDesk(),
  focused: false,
  fold: { count: 0, state: initialState() },
  halt: null,
  paused: false,
  seenPause: -1,
  selected: null,
  show: loadShow(scenario.file, timeline),
  speed: 1,
});

/**
 * Brings the folded state level with the player's position, folding forward or starting over after
 * a seek back.
 */
const syncFold = (player: Player): number => {
  const { display } = locate(player.show, player.at);
  const count = lastIndexAtOrBefore(player.show.timeline, display) + 1;
  if (count < player.fold.count) {
    player.fold = { count: 0, state: initialState() };
  }
  if (count > player.fold.count) {
    player.fold = {
      count,
      state: foldEntries(player.show.timeline.entries, count, player.fold.state, player.fold.count),
    };
  }
  return display;
};

export const App = ({
  columns,
  control,
  direct,
  directLive,
  liveFile,
  liveRuns,
  mouse,
  preset,
  profiles,
  rows: fixedRows,
  screen,
  timeline,
}: AppProps) => {
  const { exit } = useApp();
  const [, setTick] = useState(0);
  const now = performance.now();
  /* The app opens on the developers' conversations, where the engine plays them and no run was
     named. */
  const [opening] = useState(() =>
    direct === null && !directLive ? startConversation(profiles.active(), preset) : null,
  );
  const [alone] = useState(() =>
    direct?.engine === undefined
      ? null
      : startEngine(profiles.active(), { ...direct.engine, speed: 1 }),
  );
  const isAlone = direct !== null || directLive;
  const { current: model } = useRef<Model>({
    checking: false,
    click: null,
    command: 'seed',
    conversation: opening,
    endedAt: null,
    engine: alone ?? opening?.engine ?? null,
    error: '',
    grid: null,
    handle: null,
    help: false,
    helpNote: null,
    hover: null,
    idleKey: null,
    last: now,
    liveAskedAt: 0,
    liveIdle: false,
    menu: null,
    mouse: mouse !== null,
    openedAt: now,
    phase: 'running',
    player: direct === null || alone !== null ? null : newPlayer(direct, timeline),
    profile: profiles.active(),
    recording: null,
    run: startRun([]),
    screen: opening !== null || alone !== null ? 'engine' : direct === null ? 'live' : 'run',
    seekUntil: 0,
    status: null,
    statusError: '',
    stopping: false,
    stoppingRun: false,
    under: 'engine',
    watcher: directLive ? newWatcher(liveFile) : null,
  });
  const badge = (): ProfileBadge => ({
    agents: model.profile.agents,
    ci: model.profile.ci,
    github: model.profile.github,
    name: model.profile.name,
  });

  /**
   * Returns the engine run on screen.
   */
  const playing = (): EngineHost | null => {
    switch (model.screen) {
      case 'control':
      case 'live':
      case 'run':
        return null;
      case 'engine':
        return model.engine;
    }
  };

  /**
   * Returns the conversations, where the run on screen is theirs.
   */
  const talking = (): ConversationSession | null =>
    playing() === null ? null : model.conversation;

  const seconds = (): number => (performance.now() - model.openedAt) / 1000;

  const open = (next: Model['screen']): void => {
    model.screen = next;
    model.openedAt = performance.now();
  };

  /**
   * Reads the repository's state again. The old answer is cleared where something may have changed
   * it, so the menu says it is checking rather than showing what was true before.
   */
  const checkStatus = (stale = false): void => {
    if (stale) {
      model.status = null;
      model.statusError = '';
    }
    if (model.checking) {
      return;
    }
    model.checking = true;
    control.run('status', { yes: false }, line => {
      if (line.kind === 'status') {
        model.status = line;
        model.statusError = '';
      }
      if (line.kind === 'failed') {
        model.status = null;
        model.statusError = line.error;
      }
      if (line.kind === 'done' || line.kind === 'failed') {
        model.checking = false;
      }
    });
  };

  const startCommand = (command: 'reset' | 'seed', yes: boolean): void => {
    model.handle?.cancel();
    model.command = command;
    switch (model.screen) {
      case 'control':
      case 'run':
        break;
      case 'engine':
      case 'live':
        model.under = model.screen;
    }
    // Seeding real GitHub asks first; seeding the simulated one does not.
    if (command === 'seed' && !yes) {
      model.phase = 'confirm';
      model.run = startRun(control.expectedSteps('seed'));
      model.endedAt = null;
      open('control');
      return;
    }
    model.phase = command === 'reset' && !yes ? 'planning' : 'running';
    model.run = { ...startRun(control.expectedSteps(command)), plan: yes ? model.run.plan : null };
    model.endedAt = null;
    open('control');
    model.stopping = false;
    model.idleKey = null;
    model.handle = control.run(command as Command, { yes }, line => {
      /* A reset without --yes prints its plan and ends; the confirmation still waits for the
         presenter. */
      if (!yes && model.phase === 'confirm' && line.kind === 'done') {
        model.handle = null;
        return;
      }
      model.run = applyLine(model.run, line, seconds());
      if (line.kind === 'plan' && !yes) {
        model.phase = 'confirm';
      }
      if (line.kind === 'status') {
        model.status = line;
      }
      if (line.kind === 'done' || line.kind === 'failed') {
        // The question about stopping is moot once the command has ended on its own.
        model.stopping = false;
        model.phase = line.kind === 'done' ? 'done' : 'failed';
        model.endedAt = seconds();
        model.handle = null;
        /* Seed and reset print no status line of their own, so the state is read again once they
           end. */
        checkStatus(true);
      }
    });
  };

  const openMenu = (note = '', isTyped = false): void => {
    model.help = false;
    model.menu = { index: 0, isTyped, note, question: null };
    if (!isAlone) {
      checkStatus();
    }
  };

  /**
   * Leaves the seed or reset screen for the screen it was started from, which carries on as it was.
   */
  const leaveCommand = (note = ''): void => {
    model.handle?.cancel();
    model.handle = null;
    model.stopping = false;
    open(model.under);
    if (note !== '') {
      openMenu(note);
    }
  };

  /**
   * Opens the active mode: the conversations where the agents are simulated, as they were left
   * unless they start over, and otherwise the screen that follows live agents.
   */
  const openMode = (startsOver: boolean): void => {
    model.help = false;
    if (startsOver || model.conversation?.profile !== model.profile.name) {
      model.conversation = startConversation(model.profile, preset);
    }
    if (model.conversation === null) {
      model.engine = null;
      watchLive();
      return;
    }
    model.engine = model.conversation.engine;
    model.watcher = null;
    open('engine');
  };

  const switchMode = (next: RunProfile): void => {
    try {
      profiles.use(next.name);
    } catch (error) {
      openMenu(`The mode could not be switched: ${reasonOf(error)}`);
      return;
    }
    model.profile = profiles.active();
    openMode(false);
    // A different mode can mean a different GitHub, so the old answer about the repository goes.
    checkStatus(true);
  };

  /**
   * Opens the live screen on the default log, then follows the log the recorder names for the
   * active profile once it answers.
   */
  const watchLive = (): void => {
    model.watcher = newWatcher(liveFile);
    /* Until the recorder answers, nothing is known to be recording, so the default log is not shown
       as a live run. */
    model.liveIdle = liveRuns !== null;
    model.stoppingRun = false;
    open('live');
    findRun();
  };

  /**
   * Asks the recorder which log a run in progress writes, and follows it; with none, the screen
   * says it waits for a run to start, and asks again a few seconds later.
   */
  const findRun = (): void => {
    if (liveRuns === null) {
      return;
    }
    model.liveAskedAt = performance.now();
    const asked = model.watcher;
    void liveRuns.find().then(log => {
      if (model.watcher !== asked || model.screen !== 'live' || model.recording !== null) {
        return;
      }
      model.liveIdle = log === null;
      if (log !== null && asked?.tail.path !== log) {
        model.watcher = newWatcher(log);
      }
    });
  };

  /**
   * Starts a run of live agents and follows the log it writes. Where a run is already recording,
   * follows that one.
   */
  const startLiveRun = (): void => {
    if (liveRuns === null) {
      watchLive();
      return;
    }
    const recording = liveRuns.start();
    model.recording = recording;
    model.stoppingRun = false;
    model.liveIdle = false;
    model.watcher = newWatcher(recording.file);
    open('live');
    void recording.ended.then(({ code, errors }) => {
      if (model.recording !== recording) {
        return;
      }
      model.recording = null;
      model.stoppingRun = false;
      if (code === 0 || model.screen !== 'live') {
        return;
      }
      if (errors.some(line => line.includes('already in progress'))) {
        findRun();
      } else if (model.watcher?.run.entries.length === 0) {
        watchLive();
        openMenu(
          `The run could not start: ${crashMessage(errors) ?? `the recorder exited with ${code}`}`,
        );
      }
    });
  };

  const menuLines = () =>
    menuItems({
      isAlone,
      mouse: mouse === null ? null : model.mouse,
      next: nextMode(profiles.list(), model.profile),
      profile: model.profile,
      startsAgents: liveRuns !== null,
    });

  /**
   * Does what a line of the menu says, for every line that leaves the screen.
   */
  const leaveBy = (action: Exclude<MenuAction, 'mouse'>): void => {
    switch (action) {
      case 'again':
        openMode(true);
        return;
      case 'mode': {
        const next = nextMode(profiles.list(), model.profile);
        if (next !== null) {
          switchMode(next);
        }
        return;
      }
      case 'quit':
        exit();
        return;
      case 'reset':
        startCommand('reset', false);
        return;
      case 'seed':
        switch (model.profile.github) {
          case 'real':
            startCommand('seed', false);
            return;
          case 'simulated':
            startCommand('seed', true);
        }
        return;
      case 'start-agents':
        startLiveRun();
    }
  };

  const choose = (menu: MenuState, action: MenuAction): void => {
    switch (action) {
      case 'again':
      case 'mode':
      case 'quit':
      case 'reset':
      case 'seed':
      case 'start-agents': {
        // A run of live agents this screen started is asked about before anything leaves it.
        if (model.recording !== null) {
          model.menu = null;
          model.stoppingRun = true;
          return;
        }
        const isUnderWay = (model.conversation?.entry.sent ?? 0) > 0;
        menu.question = menuQuestion(
          action,
          model.profile.github,
          isUnderWay,
          () => liveRuns?.repository() ?? null,
        );
        if (menu.question === null) {
          model.menu = null;
          leaveBy(action);
        }
        return;
      }
      case 'mouse':
        model.mouse = !model.mouse;
        model.hover = null;
    }
  };

  /**
   * Takes the answer to what the menu asks: y acts, and any other key goes back to its lines.
   */
  const answerMenu = (menu: MenuState, action: MenuAction, isYes: boolean): void => {
    menu.question = null;
    switch (action) {
      case 'again':
      case 'mode':
      case 'quit':
      case 'reset':
      case 'seed':
      case 'start-agents':
        if (isYes) {
          model.menu = null;
          leaveBy(action);
        }

      case 'mouse':
    }
  };

  /**
   * Takes a key while the menu is open. Over the tiles, a letter that picks nothing is the second
   * one of a word the presenter is typing, such as merge.
   */
  const menuKey = (menu: MenuState, input: string, key: Key): void => {
    if (menu.question !== null) {
      answerMenu(menu, menu.question.action, input.toLowerCase() === 'y');
      return;
    }
    const items = menuLines();
    const picked = key.return
      ? items.at(menu.index)
      : items.find(item => item.key === input.toLowerCase());
    if (picked !== undefined) {
      menu.index = items.indexOf(picked);
      choose(menu, picked.action);
    } else if (key.upArrow || key.downArrow) {
      menu.index = (menu.index + (key.upArrow ? items.length - 1 : 1)) % items.length;
      menu.isTyped = false;
    } else if (key.escape || key.leftArrow || key.backspace || key.delete) {
      model.menu = null;
    } else if (menu.isTyped && /^[a-z' ]/.test(input) && !key.ctrl && !key.meta) {
      model.menu = null;
      onKey(`m${input}`, key);
    } else if (keyName(input, key) !== '') {
      menu.note = `${keyName(input, key)} does nothing here.`;
    }
  };

  useEffect(() => {
    if (screen !== null) {
      screen.onResize = () => setTick(tick => (tick + 1) % 1_000_000);
    }
    if (opening === null && !isAlone) {
      watchLive();
    }
    const timer = setInterval(() => {
      const current = performance.now();
      const player = model.player;
      if (model.screen === 'run' && player !== null && !player.paused) {
        player.at = Math.min(
          player.show.end,
          player.at + ((current - model.last) / 1000) * player.speed,
        );
      }
      const engine = playing();
      if (engine !== null && !engine.paused && model.menu === null) {
        /* The engine's display clock moves by the frame's own time, capped so a stalled frame never
           jumps the run. */
        engine.run = stepEngine(engine.run, Math.min(0.25, (current - model.last) / 1000));
      }
      const conversation = talking();
      if (conversation !== null) {
        tickConversation(conversation, current / 1000, model.menu !== null);
        resumeOnWords(conversation);
      }
      const watcher = model.watcher;
      if (
        model.screen === 'live' &&
        watcher !== null &&
        !watcher.paused &&
        current - watcher.lastPoll >= LivePollMs
      ) {
        watcher.lastPoll = current;
        watcher.run = pollLive(watcher.run, watcher.tail, Date.now());
      }
      if (model.player !== null && model.player.desk.seek !== null && current > model.seekUntil) {
        model.player.desk.seek = null;
      }
      if (
        model.screen === 'live' &&
        model.liveIdle &&
        model.recording === null &&
        current - model.liveAskedAt >= LiveAskMs
      ) {
        findRun();
      }
      /* The work tree moves to the busiest developer on the timer, slowly, so the frame stays a
         pure drawing. */
      const shown = view();
      if (shown !== null) {
        tickView(shown.on, shown.state, shown.display);
      }
      model.last = current;
      setTick(tick => (tick + 1) % 1_000_000);
    }, 40);
    return () => {
      clearInterval(timer);
      model.handle?.cancel();
    };
  }, []);

  // Output that is not a terminal has no size, although Node's types give it one.
  const terminal: Partial<Pick<NodeJS.WriteStream, 'columns' | 'rows'>> = process.stdout;
  const cols = columns ?? terminal.columns ?? 150;
  const rows = fixedRows ?? Math.max(1, (terminal.rows ?? 43) - (screen === null ? 1 : 0));

  /**
   * Moves the show by `delta` seconds and shows the ⏪/⏩ chip for a moment.
   */
  const seek = (player: Player, delta: number): void => {
    player.at = Math.max(0, Math.min(player.show.end, player.at + delta));
    player.desk.seek = { delta };
    model.seekUntil = performance.now() + SeekChipMs;
  };

  /**
   * The desk on screen now, with the board it shows, or null off the run and live screens.
   */
  const view = (): null | {
    display: number;
    on: EngineHost | Player | Watcher;
    state: BoardState;
  } => {
    if (model.screen === 'engine' && model.engine !== null) {
      const { run } = model.engine;
      return { display: run.clock, on: model.engine, state: run.state };
    }
    if (model.screen === 'run' && model.player !== null) {
      const player = model.player;
      return { display: syncFold(player), on: player, state: player.fold.state };
    }
    if (model.screen === 'live' && model.watcher !== null) {
      const watcher = model.watcher;
      return { display: liveNow(watcher.run, Date.now()), on: watcher, state: watcher.run.state };
    }
    return null;
  };

  const onMouse = (event: MouseEvent): void => {
    if (!model.mouse) {
      return;
    }
    model.hover = { x: event.x, y: event.y };
    if (event.kind === 'move' || event.kind === 'up') {
      return;
    }
    const target = model.grid?.targetAt(event.x, event.y);
    if (model.menu !== null) {
      switch (event.kind) {
        case 'down': {
          const item =
            event.button === 0 && target?.action.kind === 'menu'
              ? menuLines().at(target.action.index)
              : undefined;
          if (item === undefined) {
            model.menu = null;
          } else {
            choose(model.menu, item.action);
          }
          return;
        }
        case 'wheel':
          return;
      }
    }
    const tiles = talking();
    if (tiles?.entry.isPanelView === false) {
      conversationMouse(tiles, event, target?.action);
      return;
    }
    const desk = view();
    if (event.kind === 'wheel') {
      if (desk === null) {
        return;
      }
      /* The wheel steps whatever is under it: the agent selection over the flow or inspector,
         otherwise that panel's tabs. */
      const panel = model.grid?.targets
        .filter(
          entry =>
            entry.action.kind === 'panel' &&
            event.x >= entry.x &&
            event.x < entry.x + entry.w &&
            event.y >= entry.y &&
            event.y < entry.y + entry.h,
        )
        .pop();
      if (panel?.action.kind !== 'panel') {
        return;
      }
      const id = panel.action.panel as PanelId;
      /* The wheel steps what is under it: the cursor through the work tree, which stops it
         following, otherwise that panel's tabs. */
      if (id === 'tree') {
        if (desk.on.desk.focus !== 'tree' || desk.on.desk.level === 'grid') {
          desk.on.desk.focus = 'tree';
          desk.on.desk.level = 'panel';
        }
        onKey('', { ...NoKey, downArrow: event.button > 0, upArrow: event.button < 0 });
      } else {
        const count = panelTabs(id, { state: desk.state } as Parameters<
          typeof panelTabs
        >[1]).length;
        if (count > 0) {
          const current = desk.on.desk.tabs[id] ?? (id === 'reviews' ? count - 1 : 0);
          desk.on.desk.tabs[id] = (current + event.button + count) % count;
        }
      }
      return;
    }
    // A right-click goes back one level, as ← does.
    if (event.button === 2) {
      onKey('', { ...NoKey, leftArrow: true });
      return;
    }
    if (event.button !== 0 || target === undefined) {
      return;
    }
    const clickedAt = performance.now();
    const key = `${target.action.kind}:${JSON.stringify(target.action)}`;
    const double =
      model.click !== null && model.click.key === key && clickedAt - model.click.at < DoubleClickMs;
    model.click = double ? null : { at: clickedAt, key };
    const action = target.action;
    switch (action.kind) {
      case 'back':
        onKey('', { ...NoKey, leftArrow: true });
        return;
      case 'menu':
        return;
      case 'seek': {
        const player = model.player;
        if (model.screen !== 'run' || player === null) {
          return;
        }
        const fraction = Math.max(0, Math.min(1, (event.x - action.x + 0.5) / action.w));
        seek(player, fraction * player.show.end - player.at);
        return;
      }
    }
    if (desk === null) {
      return;
    }
    const opened = desk.on.desk;
    if (action.kind === 'panel') {
      // A click picks a panel on the grid; a second click opens it, as ⏎ does.
      if (opened.level === 'grid') {
        opened.focus = action.panel as PanelId;
        if (double) {
          opened.level = 'panel';
          opened.item = 0;
        }
      }
    } else if (action.kind === 'title') {
      // A panel's title opens it from the grid, and goes back to the grid from inside it.
      if (opened.level === 'grid') {
        opened.focus = action.panel as PanelId;
        opened.level = 'panel';
        opened.item = 0;
      } else {
        opened.level = 'grid';
      }
    } else if (action.kind === 'tab') {
      desk.on.desk.focus = action.panel as PanelId;
      desk.on.desk.tabs[action.panel as PanelId] = action.index;
    } else if (action.kind === 'agent') {
      // Picks the agent's node in the work tree, and a double-click opens its detail.
      desk.on.desk.focus = 'tree';
      desk.on.desk.tree = { ...desk.on.desk.tree, cursor: action.id, follow: false };
      desk.on.desk.level = double ? 'detail' : 'panel';
    }
  };
  if (mouse !== null) {
    mouse.handle = onMouse;
  }

  useEffect(() => {
    screen?.setMouse(model.mouse);
  });

  /**
   * What a key does on the screen showing. A click on a "back" hint calls it with ←.
   */
  const onKey = (input: string, key: Key): void => {
    const letter = input.toLowerCase();
    if (model.menu !== null) {
      menuKey(model.menu, input, key);
      return;
    }
    const conversation = talking();
    // Tab flips the view from the list of keys too, which closes.
    if (model.help && conversation !== null && key.tab && !key.shift) {
      model.help = false;
    }
    const left =
      conversation === null || model.help
        ? null
        : conversationKey(conversation, input, key, performance.now() / 1000, Math.floor(rows / 2));
    switch (left) {
      case 'handled':
        return;
      case 'help':
        model.help = true;
        model.helpNote = null;
        return;
      case 'menu':
        openMenu('', true);
        return;
      case null:
        break;
      case 'speed':
        if (model.engine !== null) {
          hostEngineKey(model.engine, input, key, cols, rows);
        }
        return;
    }
    if (letter === 'm' && view() !== null && !model.stoppingRun && !model.help) {
      openMenu();
      return;
    }
    if (model.screen === 'control') {
      if (model.phase === 'confirm') {
        const nothing = model.run.plan !== null && planIsEmpty(model.run.plan);
        if (letter === 'y' && !nothing) {
          startCommand(model.command, true);
        } else {
          leaveCommand();
        }
        return;
      }
      if (model.phase === 'done' || model.phase === 'failed') {
        if (key.return || key.escape || key.leftArrow || letter === 'q' || input === ' ') {
          // The board is back at its start, so the conversations are too.
          if (model.run.done === null) {
            leaveCommand();
          } else {
            openMode(true);
          }
        }
        return;
      }
      if (model.phase === 'planning') {
        // Reading the plan changes nothing, so leaving it needs no question.
        if (letter === 'q' || key.escape || key.leftArrow) {
          leaveCommand();
        }
        return;
      }
      if (model.stopping) {
        if (letter === 'y') {
          leaveCommand(
            model.command === 'seed'
              ? 'Stopped partway: the repository is half-seeded. ' +
                  'Press R to reset it before seeding again.'
              : 'Stopped partway: the reset is not finished. Press R to run it again.',
          );
        } else {
          model.stopping = false;
        }
        return;
      }
      if (letter === 'q' || key.escape || key.leftArrow) {
        model.stopping = true;
        model.idleKey = null;
      } else {
        model.idleKey = keyName(input, key) || null;
      }
      return;
    }
    /* ? lists every key at this level; while it is open, ? ← and esc close it and nothing else
       acts. */
    if (view() !== null && (model.help || input === '?')) {
      if (!model.help || input === '?' || key.escape || key.leftArrow) {
        model.help = !model.help;
        model.helpNote = null;
      }
      return;
    }
    if (letter === 'o' && view() !== null) {
      openOnGitHub();
      return;
    }
    if (model.screen === 'live') {
      const watcher = model.watcher;
      if (watcher === null) {
        return;
      }
      if (model.stoppingRun) {
        model.stoppingRun = false;
        if (letter === 'y') {
          model.recording?.stop();
          model.recording = null;
          watchLive();
          openMenu('Stopped the run.');
        }
        return;
      }
      if (input === ' ') {
        watcher.held = liveNow(watcher.run, Date.now());
        watcher.paused = !watcher.paused;
        watcher.halt = null;
        return;
      }
      if (letter === 'q') {
        // Leaving a run this screen started asks first.
        if (model.recording === null) {
          exit();
        } else {
          model.stoppingRun = true;
        }
        return;
      }
      nameUnhandled(
        deskKey(
          watcher,
          input,
          key,
          watcher.run.state,
          liveNow(watcher.run, Date.now()),
          cols,
          rows,
        ),
        input,
        key,
      );
      return;
    }
    if (model.screen === 'engine') {
      const engine = model.engine;
      if (engine !== null) {
        engineKey(engine, input, key);
      }
      return;
    }
    const player = model.player;
    if (player === null) {
      return;
    }
    if (letter === 'q') {
      exit();
    } else if (input === ' ') {
      player.paused = !player.paused;
      player.halt = null;
    } else if (letter === 'r') {
      player.at = 0;
      player.paused = false;
      player.selected = null;
      player.focused = false;
    } else if (input === '[' || input === ',' || input === ']' || input === '.') {
      const delta = input === '[' || input === ',' ? -SeekSeconds : SeekSeconds;
      seek(player, delta);
    } else if (input === '+' || input === '=' || input === '-' || input === '_') {
      const index = Speeds.indexOf(player.speed);
      const next = Math.max(
        0,
        Math.min(
          Speeds.length - 1,
          (index < 0 ? 1 : index) + (input === '-' || input === '_' ? -1 : 1),
        ),
      );
      player.speed = Speeds.at(next) ?? 1;
    } else {
      nameUnhandled(
        deskKey(player, input, key, player.fold.state, syncFold(player), cols, rows),
        input,
        key,
      );
    }
  };

  /**
   * Takes a key on an engine run: space pauses, + and - change how fast the world moves, p switches
   * between the autopilot and the presenter choosing each action, and the rest move round the desk.
   */
  function engineKey(engine: EngineHost, input: string, key: Key): void {
    const move = hostEngineKey(engine, input, key, cols, rows);
    switch (move) {
      case 'handled':
        return;
      case 'out':
        if (model.conversation !== null) {
          flipView(model.conversation);
        } else if (input.toLowerCase() === 'q') {
          exit();
        }
        return;
      case 'unhandled':
        noSuchKey(input, key);
    }
  }

  /**
   * Opens the pull request the frame is about in the default browser: the one a pause point names,
   * else the one in focus. Says why where there is none, or where the run names no GitHub
   * repository.
   */
  function openOnGitHub(): void {
    const shown = view();
    const pr = model.grid?.pullRequest ?? null;
    const repo =
      shown?.state.run?.repo ?? (model.engine === null ? null : engineRepo(model.engine.run));
    if (pr === null || repo === null) {
      model.help = true;
      model.helpNote =
        pr === null
          ? 'o opens a pull request on GitHub: ' +
            'pick one in PULL REQUESTS, REVIEWS or the work tree first.'
          : 'This run names no GitHub repository, so there is nothing to open. These keys do:';
      return;
    }
    const url = `https://github.com/${repo}/pull/${pr}`;
    spawn(Openers[process.platform] ?? 'xdg-open', [url], {
      detached: true,
      stdio: 'ignore',
    }).unref();
  }

  /**
   * A key as the screen names it, or nothing for a modifier on its own or a control chord.
   */
  function keyName(input: string, key: Key): string {
    if (key.ctrl || key.meta) {
      return '';
    }
    return key.upArrow
      ? '↑'
      : key.downArrow
        ? '↓'
        : key.rightArrow
          ? '→'
          : key.return
            ? '⏎'
            : key.tab
              ? 'Tab'
              : input.trim();
  }

  /**
   * Opens the list of keys where the desk had no use for a key.
   */
  function nameUnhandled(move: DeskMove, input: string, key: Key): void {
    switch (move) {
      case 'handled':
      case 'out':
        return;
      case 'unhandled':
        noSuchKey(input, key);
    }
  }

  /**
   * Opens the list of keys for a key that does nothing where the viewer is, naming it, so no key is
   * silently ignored.
   */
  function noSuchKey(input: string, key: Key): void {
    const name = keyName(input, key);
    if (name === '') {
      return;
    }
    model.help = true;
    model.helpNote = `${name} does nothing here. These keys do:`;
  }
  useInput(onKey);

  let grid: Grid;
  if (model.screen === 'engine' && model.engine !== null) {
    const engine = model.engine;
    grid =
      model.conversation?.entry.isPanelView === false
        ? drawConversation(model.conversation, {
            cols,
            now: performance.now() / 1000,
            profile: badge(),
            rows,
          })
        : drawEngine(engine.run, {
            cols,
            desk: engine.desk,
            focused: engine.focused,
            form: engine.formOpen ? engine.form : null,
            halt: engine.halt,
            paused: engine.paused,
            profile: badge(),
            rows,
            selected: engine.selected,
          });
  } else if (model.screen === 'run' && model.player !== null) {
    const player = model.player;
    syncFold(player);
    grid = drawShow(player.show, player.fold.state, player.at, {
      cols,
      desk: player.desk,
      focused: player.focused,
      halt: player.halt,
      paused: player.paused,
      profile: badge(),
      rows,
      selected: player.selected,
      speed: player.speed,
    });
  } else if (model.screen === 'live' && model.watcher !== null) {
    const watcher = model.watcher;
    /* With nothing recording, no event of an old log on disk reaches the screen: not the body, the
       header or the tabs. */
    const run = model.liveIdle ? startLive(watcher.run.path) : watcher.run;
    grid = drawLive(run, watcher.paused ? watcher.held : liveNow(run, Date.now()), {
      cols,
      desk: watcher.desk,
      focused: watcher.focused,
      halt: watcher.halt,
      paused: watcher.paused,
      profile: badge(),
      rows,
      run: {
        idle: model.liveIdle,
        recording: model.recording !== null,
        stopping: model.stoppingRun,
      },
      selected: watcher.selected,
    });
  } else {
    grid = renderControl({
      cols,
      command: model.command,
      control,
      endedAt: model.endedAt,
      idleKey: model.idleKey,
      phase: model.phase,
      profile: badge(),
      rows,
      run: model.run,
      stopping: model.stopping,
      time: seconds(),
    });
  }
  if (model.menu !== null) {
    drawMenu(grid, {
      github: model.profile.github,
      index: model.menu.index,
      isStandIn: control.standIn,
      items: menuLines(),
      note: model.menu.note,
      question: model.menu.question,
      repository: isAlone
        ? null
        : (model.status ??
          (model.statusError === '' ? 'checking what is there' : `not read: ${model.statusError}`)),
    });
  }
  if (model.mouse) {
    drawHover(grid, model.hover);
  }
  const shown = view();
  if (model.help && shown !== null) {
    drawHelp(
      grid,
      model.conversation?.entry.isPanelView === false
        ? EntryHelp
        : deskHelp(
            { cols, desk: shown.on.desk, display: shown.display, rows, state: shown.state },
            HelpSources[model.screen],
            model.conversation !== null,
          ),
      model.helpNote,
    );
  }
  model.grid = grid;
  useEffect(() => {
    screen?.draw(grid);
  });
  if (screen !== null) {
    return null;
  }
  return (
    <Box flexDirection='column'>
      {grid.toLines().map((segments, index) => (
        <Line key={index} segments={segments} />
      ))}
    </Box>
  );
};

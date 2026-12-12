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
import type { MouseEvent } from './mouse.ts';
import type { TimelineOptions } from './player.ts';
import type { ProfileStore, RunProfile } from './profiles.ts';
import type { Desk, PanelId, ProfileBadge } from './render/context.ts';
import type { ControlPhase } from './render/control.ts';
import type { Grid, Segment } from './render/grid.ts';
import type { Scenario } from './scenarios.ts';
import type { Screen } from './screen.ts';
import type { Show } from './segments.ts';
import type { BoardState } from './state.ts';
import type { Key } from 'ink';

import { crashMessage } from './control/real.ts';
import { applyLine, startRun } from './control/state.ts';
import { drawEngine, engineRepo, startProfileRun, stepEngine } from './engine.ts';
import {
  conversationKey,
  conversationMouse,
  drawConversation,
  EntryHelp,
  flipView,
  startConversation,
  tickConversation,
} from './entry/session.ts';
import { engineKey as hostEngineKey, tickView } from './host.ts';
import { drawLive, liveNow, LogTail, pollLive, startLive } from './live.ts';
import { lastIndexAtOrBefore } from './player.ts';
import { EditorFields, stepField } from './profiles.ts';
import { initialForm } from './render/action.ts';
import { drawHelp, drawHover } from './render/chrome.ts';
import { initialDesk } from './render/context.ts';
import { renderControl } from './render/control.ts';
import { panelTabs } from './render/desk.ts';
import { MenuItems, renderHome } from './render/home.ts';
import { deskHelp, deskKey } from './render/nav.ts';
import { recordedScenario } from './scenarios.ts';
import { loadShow } from './screens.ts';
import { locate } from './segments.ts';
import { drawShow } from './show.ts';
import { foldEntries, initialState } from './state.ts';

export interface AppProps {
  columns: null | number;
  control: ScenarioControl;
  /**
   * Set to open straight on a run, as `replay <file>` does. Leaving that run then quits.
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
   * The run profiles, read and switched from Home.
   */
  profiles: ProfileStore;
  rows: null | number;
  scenarios: Scenario[];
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

/**
 * A run the simulation engine plays in this process, with the desk it is shown on.
 */
interface Model {
  /**
   * When the last status check started or ended, for the timed refresh on Home.
   */
  checkedAt: number;
  checking: boolean;
  choosing: null | number;
  /**
   * The last left click, to tell a double-click.
   */
  click: null | { at: number; key: string };
  command: 'reset' | 'seed';
  /**
   * The run driven from the developers' conversations, whose engine is the one on screen.
   */
  conversation: ConversationSession | null;
  /**
   * The profile being written, and the field the cursor is on.
   */
  editing: null | { field: number; profile: RunProfile };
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
  menu: number;
  /**
   * Whether the terminal reports the mouse; `m` turns it off so the terminal can select text.
   */
  mouse: boolean;
  notice: string;
  openedAt: number;
  phase: ControlPhase;
  /**
   * The row the profile picker's cursor is on, while it is open.
   */
  picking: null | number;
  player: null | Player;
  /**
   * The scripted run on the run screen, so n can play the one after it.
   */
  playing: null | Scenario;
  /**
   * The active run profile, read again whenever it changes.
   */
  profile: RunProfile;
  /**
   * Every profile, read again whenever one is saved, so no frame reads the disk.
   */
  profileList: RunProfile[];
  /**
   * The run of live agents this screen started, until it ends or is stopped.
   */
  recording: null | Recording;
  run: ControlRun;
  screen: 'control' | 'engine' | 'home' | 'live' | 'run';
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
  watcher: null | Watcher;
}

/**
 * Milliseconds between two clicks that make a double-click.
 */
const DoubleClickMs = 400;

/**
 * Milliseconds between two reads of the repository's state while Home is showing.
 */
const StatusRefreshMs = 15_000;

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

const GitHubWords = {
  real: 'REAL GitHub',
  simulated: 'simulated GitHub',
} as const satisfies Record<RunProfile['github'], string>;

/**
 * Defines the list of keys each screen shows, by what it is drawn from.
 */
const HelpSources = {
  control: 'log',
  engine: 'engine',
  home: 'log',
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
  scenarios,
  screen,
  timeline,
}: AppProps) => {
  const { exit } = useApp();
  const [, setTick] = useState(0);
  const now = performance.now();
  /* The app opens on the developers' conversations, where the engine plays them and no log was
     named. */
  const [opening] = useState(() =>
    direct === null && !directLive ? startConversation(profiles.active(), preset) : null,
  );
  const { current: model } = useRef<Model>({
    checkedAt: now,
    checking: false,
    choosing: null,
    click: null,
    command: 'seed',
    conversation: opening,
    editing: null,
    endedAt: null,
    engine: opening?.engine ?? null,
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
    menu: 0,
    mouse: mouse !== null,
    notice: '',
    openedAt: now,
    phase: 'running',
    picking: null,
    player: direct === null ? null : newPlayer(direct, timeline),
    playing: direct,
    profile: profiles.active(),
    profileList: profiles.list(),
    recording: null,
    run: startRun([]),
    screen: directLive ? 'live' : direct === null ? (opening === null ? 'home' : 'engine') : 'run',
    seekUntil: 0,
    status: null,
    statusError: '',
    stopping: false,
    stoppingRun: false,
    watcher: directLive ? newWatcher(liveFile) : null,
  });
  const badge = (): ProfileBadge => ({
    agents: model.profile.agents,
    ci: model.profile.ci,
    github: model.profile.github,
    name: model.profile.name,
  });

  /**
   * Makes a profile the active one, for this screen and every demo command.
   */
  const useProfile = (name: string): void => {
    try {
      profiles.use(name);
      model.profileList = profiles.list();
      model.profile = profiles.active();
      model.notice = `Run profile: ${model.profile.name}, ${GitHubWords[model.profile.github]}`;
      /* A different profile can mean a different GitHub, so the old answer goes and the panel reads
         it again. */
      checkStatus(true);
    } catch (error) {
      model.notice = `The profile could not be switched: ${reasonOf(error)}`;
    }
    model.picking = null;
  };

  /**
   * Finds the scenario the active profile's `recording` names: by id or file, and `scripted` is the
   * first log.
   */
  const recorded = (): Scenario | undefined => recordedScenario(model.profile.recording, scenarios);

  /**
   * Saves the profile being written and makes it the active one.
   */
  const saveDraft = (): void => {
    const draft = model.editing;
    if (draft === null) {
      return;
    }
    const name = draft.profile.name.trim();
    if (name === '') {
      model.notice = 'Give the profile a name first.';
      return;
    }
    if (model.profileList.some(profile => profile.name === name)) {
      model.notice = `There is already a profile named "${name}"; pick another name.`;
      return;
    }
    try {
      profiles.save({
        ...draft.profile,
        description: draft.profile.description || 'written in Mission Control',
        name,
      });
      model.editing = null;
      useProfile(name);
    } catch (error) {
      model.notice = `The profile could not be saved: ${reasonOf(error)}`;
    }
  };

  const seconds = (): number => (performance.now() - model.openedAt) / 1000;

  const open = (next: Model['screen']): void => {
    model.screen = next;
    model.openedAt = performance.now();
  };

  /**
   * Reads the repository's state again. After something may have changed it, the old answer is
   * cleared so the panel says it is checking rather than showing what was true before; a timed
   * refresh keeps it until the new one lands.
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
    model.checkedAt = performance.now();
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
        model.checkedAt = performance.now();
      }
    });
  };

  const startCommand = (command: 'reset' | 'seed', yes: boolean): void => {
    model.handle?.cancel();
    model.command = command;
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

  const goHome = (notice = ''): void => {
    model.handle?.cancel();
    model.handle = null;
    model.player = null;
    model.watcher = null;
    model.engine = null;
    model.conversation = null;
    model.choosing = null;
    model.stopping = false;
    model.notice = notice;
    open('home');
    checkStatus(true);
  };

  const play = (scenario: Scenario): void => {
    if (scenario.engine !== undefined) {
      try {
        model.engine = {
          desk: initialDesk(),
          focused: false,
          form: initialForm(),
          formOpen: false,
          halt: null,
          paused: false,
          run: startProfileRun(model.profile, {
            mode: scenario.engine.mode,
            scenario: scenario.engine.scenario,
            speed: 1,
          }),
          seenPause: -1,
          selected: null,
        };
        model.playing = scenario;
        model.help = false;
        open('engine');
      } catch (error) {
        model.notice = `The engine could not start: ${reasonOf(error)}`;
      }
      return;
    }
    try {
      model.player = newPlayer(scenario, timeline);
      model.playing = scenario;
      model.help = false;
      open('run');
    } catch (error) {
      model.notice = `That log could not be played: ${reasonOf(error)}`;
    }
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
        goHome(
          `The run could not start: ${crashMessage(errors) ?? `the recorder exited with ${code}`}`,
        );
      }
    });
  };

  /**
   * Plays the run at a place in the list, where there is one.
   */
  const playAt = (index: number): void => {
    const scenario = scenarios.at(index);
    if (scenario !== undefined) {
      play(scenario);
    }
  };

  const chooseAt = (index: number): void => {
    const item = MenuItems.at(index);
    if (item !== undefined) {
      choose(item.id);
    }
  };

  const choose = (id: (typeof MenuItems)[number]['id']): void => {
    if (id === 'quit') {
      exit();
    } else if (id === 'live') {
      watchLive();
    } else if (id === 'profile') {
      model.picking = Math.max(
        0,
        model.profileList.findIndex(profile => profile.name === model.profile.name),
      );
    } else if (id === 'seed') {
      startCommand('seed', model.profile.github !== 'real');
    } else if (id === 'reset') {
      startCommand('reset', false);
    } else if (model.profile.agents === 'live') {
      // Live agents write their own log; Run the demo starts them and the run screen follows it.
      startLiveRun();
    } else if (scenarios.length === 0) {
      model.notice =
        'No scripted run is on disk. Run ' +
        '`yarn workspace @larder/demo mission-control:scenario` to write them.';
    } else if (scenarios.length === 1) {
      playAt(0);
    } else {
      /* Every run is offered, with the profile's own one under the cursor, so another can be picked
         after any demo. */
      const own = recorded();
      model.choosing = Math.max(0, own === undefined ? 0 : scenarios.indexOf(own));
    }
  };

  useEffect(() => {
    if (screen !== null) {
      screen.onResize = () => setTick(tick => (tick + 1) % 1_000_000);
    }
    if (direct === null && !directLive) {
      checkStatus();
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
      const engine = model.engine;
      if (model.screen === 'engine' && engine !== null && !engine.paused) {
        /* The engine's display clock moves by the frame's own time, capped so a stalled frame never
           jumps the run. */
        engine.run = stepEngine(engine.run, Math.min(0.25, (current - model.last) / 1000));
      }
      if (model.conversation !== null && engine !== null) {
        tickConversation(model.conversation, current / 1000);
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
      if (
        model.screen === 'home' &&
        direct === null &&
        !directLive &&
        !model.checking &&
        current - model.checkedAt >= StatusRefreshMs
      ) {
        checkStatus();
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

  const noKey = {
    downArrow: false,
    escape: false,
    leftArrow: false,
    return: false,
    rightArrow: false,
    shift: false,
    tab: false,
    upArrow: false,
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
    if (model.conversation?.entry.isPanelView === false) {
      conversationMouse(model.conversation, event, target?.action);
      return;
    }
    const desk = view();
    if (event.kind === 'wheel') {
      if (model.screen === 'home') {
        model.menu = (model.menu + MenuItems.length + event.button) % MenuItems.length;
        return;
      }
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
        onKey('', { ...noKey, downArrow: event.button > 0, upArrow: event.button < 0 } as Key);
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
      onKey('', { ...noKey, leftArrow: true } as Key);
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
        onKey('', { ...noKey, leftArrow: true } as Key);
        return;
      case 'menu':
        if (model.screen === 'home' && model.choosing === null) {
          model.menu = action.index;
          model.notice = '';
          chooseAt(action.index);
        }
        return;
      case 'profile': {
        const profile = model.profileList.at(action.index);
        if (model.screen === 'home' && model.picking !== null && profile !== undefined) {
          useProfile(profile.name);
        }
        return;
      }
      case 'scenario':
        if (model.screen === 'home' && model.choosing !== null) {
          playAt(action.index);
        }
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
    const left =
      model.conversation === null || model.help
        ? null
        : conversationKey(
            model.conversation,
            input,
            key,
            performance.now() / 1000,
            Math.floor(rows / 2),
          );
    switch (left) {
      case 'handled':
        return;
      case 'help':
        model.help = true;
        model.helpNote = null;
        return;
      case null:
        break;
      case 'speed':
        if (model.engine !== null) {
          hostEngineKey(model.engine, input, key, cols, rows);
        }
        return;
    }
    if (
      letter === 'm' &&
      mouse !== null &&
      model.editing === null &&
      (model.screen !== 'home' || model.choosing === null)
    ) {
      model.mouse = !model.mouse;
      model.hover = null;
      return;
    }
    if (model.screen === 'home') {
      if (model.editing !== null) {
        const draft = model.editing;
        const field = EditorFields.at(draft.field) ?? 'name';
        /* ← changes a value field, so only the name field, which has no values to step, takes it as
           back. */
        if (key.escape || (key.leftArrow && field === 'name')) {
          model.editing = null;
        } else if (key.return) {
          saveDraft();
        } else if (key.upArrow || key.tab) {
          draft.field =
            (draft.field + EditorFields.length - (key.upArrow ? 1 : -1)) % EditorFields.length;
        } else if (key.downArrow) {
          draft.field = (draft.field + 1) % EditorFields.length;
        } else if (key.leftArrow || key.rightArrow) {
          draft.profile = stepField(draft.profile, field, key.rightArrow ? 1 : -1);
        } else if (field === 'name' && (key.backspace || key.delete)) {
          draft.profile = { ...draft.profile, name: draft.profile.name.slice(0, -1) };
        } else if (field === 'name') {
          // A fast typist or a paste delivers several characters in one event.
          const typed = [...input.toLowerCase()].filter(char => /^[a-z0-9-]$/.test(char)).join('');
          draft.profile = { ...draft.profile, name: (draft.profile.name + typed).slice(0, 24) };
        }
        return;
      }
      if (model.picking !== null) {
        const list = model.profileList;
        if (key.escape || key.leftArrow || letter === 'q') {
          model.picking = null;
        } else if (key.upArrow || letter === 'k') {
          model.picking = (model.picking + list.length - 1) % list.length;
        } else if (key.downArrow || letter === 'j') {
          model.picking = (model.picking + 1) % list.length;
        } else if (key.return) {
          const picked = list.at(model.picking);
          if (picked !== undefined) {
            useProfile(picked.name);
          }
        } else if (letter === 'n') {
          model.editing = {
            field: 0,
            profile: { ...(list.at(model.picking) ?? model.profile), description: '', name: '' },
          };
        }
        return;
      }
      if (model.choosing !== null) {
        const digit = Number.parseInt(input, 10);
        if (key.escape || key.leftArrow || letter === 'q') {
          model.choosing = null;
        } else if (key.upArrow || letter === 'k') {
          model.choosing = (model.choosing + scenarios.length - 1) % scenarios.length;
        } else if (key.downArrow || letter === 'j') {
          model.choosing = (model.choosing + 1) % scenarios.length;
        } else if (key.return) {
          playAt(model.choosing);
        } else if (digit >= 1 && digit <= scenarios.length) {
          playAt(digit - 1);
        }
        return;
      }
      model.notice = '';
      if (key.upArrow || letter === 'k') {
        model.menu = (model.menu + MenuItems.length - 1) % MenuItems.length;
      } else if (key.downArrow || letter === 'j') {
        model.menu = (model.menu + 1) % MenuItems.length;
      } else if (key.return) {
        chooseAt(model.menu);
      } else {
        const index = MenuItems.findIndex(item => item.key.toLowerCase() === letter);
        if (index >= 0) {
          model.menu = index;
          chooseAt(index);
        } else if (keyName(input, key) !== '') {
          model.notice =
            `${keyName(input, key)} does nothing here. ` +
            'Press a letter from the list, or ↑↓ and ⏎.';
        }
      }
      return;
    }
    if (model.screen === 'control') {
      if (model.phase === 'confirm') {
        const nothing =
          model.run.plan !== null &&
          model.run.plan.closes.issues.length +
            model.run.plan.closes.pullRequests.length +
            model.run.plan.deletesBranches.length +
            model.run.plan.discardsCommits.length ===
            0;
        if (letter === 'y' && !nothing) {
          startCommand(model.command, true);
        } else {
          goHome('Nothing was changed.');
        }
        return;
      }
      if (model.phase === 'done' || model.phase === 'failed') {
        if (key.return || key.escape || key.leftArrow || letter === 'q' || input === ' ') {
          goHome(model.run.done ?? '');
        }
        return;
      }
      if (model.phase === 'planning') {
        // Reading the plan changes nothing, so leaving it needs no question.
        if (letter === 'q' || key.escape || key.leftArrow) {
          goHome('Nothing was changed.');
        }
        return;
      }
      if (model.stopping) {
        if (letter === 'y') {
          goHome(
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
          goHome('Stopped the run.');
        }
        return;
      }
      if (input === ' ') {
        watcher.held = liveNow(watcher.run, Date.now());
        watcher.paused = !watcher.paused;
        watcher.halt = null;
        return;
      }
      const move =
        letter === 'q'
          ? 'out'
          : deskKey(
              watcher,
              input,
              key,
              watcher.run.state,
              liveNow(watcher.run, Date.now()),
              cols,
              rows,
            );
      if (move === 'out') {
        // Leaving a run this screen started asks first.
        if (model.recording !== null) {
          model.stoppingRun = true;
        } else if (directLive) {
          exit();
        } else {
          goHome();
        }
      } else if (move === 'unhandled') {
        noSuchKey(input, key);
      }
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
      if (direct === null) {
        goHome();
      } else {
        exit();
      }
    } else if (input === ' ') {
      player.paused = !player.paused;
      player.halt = null;
    } else if (letter === 'n' && direct === null && scenarios.length > 0) {
      // The next scripted run, wrapping round, from the start.
      const index = model.playing === null ? -1 : scenarios.indexOf(model.playing);
      playAt((index + 1) % scenarios.length);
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
      const move = deskKey(player, input, key, player.fold.state, syncFold(player), cols, rows);
      if (move === 'out') {
        // ← out of the grid goes Home, as q does.
        if (direct === null) {
          goHome();
        } else {
          exit();
        }
      } else if (move === 'unhandled') {
        noSuchKey(input, key);
      }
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
      case 'home':
        if (model.conversation === null) {
          goHome();
        } else {
          flipView(model.conversation);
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
  } else if (model.screen === 'control') {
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
  } else {
    grid = renderHome({
      checking: model.checking,
      choosing: model.choosing,
      cols,
      control,
      editing: model.editing,
      mouse: mouse === null ? null : model.mouse,
      notice: model.notice,
      picking: model.picking,
      profile: model.profile,
      profiles: model.profileList,
      rows,
      scenarios,
      selected: model.menu,
      status: model.status,
      statusError: model.statusError,
      time: seconds(),
    });
  }
  if (model.player !== null) {
    model.player.desk.mouse = model.mouse;
  }
  if (model.watcher !== null) {
    model.watcher.desk.mouse = model.mouse;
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

import type { RunEvent } from './events.ts';
import type { TimedEvent } from './player.ts';
import type { RunProfile } from './profiles.ts';
import type { ActionForm } from './render/action.ts';
import type { Desk, ProfileBadge } from './render/context.ts';
import type { Grid } from './render/grid.ts';
import type { BoardState } from './state.ts';
import type { World, WorldOptions } from '../../sim/types.mts';

import { createWorld } from '../../sim/world.mts';

import { isSettled } from './outcome.ts';
import { actionRect, drawActionPanel, promptSegments } from './render/action.ts';
import { renderShow, tooSmall } from './render/frame.ts';
import { fit } from './render/grid.ts';
import { Palette } from './render/theme.ts';
import { initialState, reduce, withoutMachineIn } from './state.ts';

export type EngineScenario = WorldOptions['scenario'];
export type EngineMode = WorldOptions['mode'];

/**
 * Defines the run second 0 the engine stamps its events from, per the control contract.
 */
const EngineEpoch = Date.parse('2026-12-11T14:00:00.000Z');

/**
 * Defines a run the simulation engine plays in process. Its display clock is its own: it moves only
 * while the run plays and the world is not waiting on GitHub, so a pause or a slow write never
 * makes the screen jump ahead on resume.
 */
export interface EngineRun {
  /**
   * Display seconds since the run started.
   */
  clock: number;
  entries: TimedEvent[];
  /**
   * Whether real agents play it, at the speed they work.
   */
  isRealTime: boolean;
  /**
   * Whether it is played from a log, which takes a speed whoever its agents were.
   */
  isReplay: boolean;
  /**
   * Whether the world writes what it does to GitHub as it goes.
   */
  mirror: boolean;
  mode: EngineMode;
  /**
   * The speed before the last change, which the header names so a change reads against what it came
   * from.
   */
  previousSpeed: null | number;
  scenario: EngineScenario;
  seed: number;
  /**
   * Run seconds the world moves per display second.
   */
  speed: number;
  state: BoardState;
  world: World;
}

export const startEngine = (
  scenario: EngineScenario,
  mode: EngineMode,
  seed: number,
  speed = 1,
  make: (options: WorldOptions) => World = createWorld,
  /**
   * Further options for the world, such as whether it mirrors to GitHub, passed through as the
   * engine names them.
   */
  extra: Readonly<Record<string, unknown>> = {},
): EngineRun => ({
  clock: 0,
  entries: [],
  isRealTime: false,
  isReplay: false,
  mirror: extra['mirror'] === true,
  mode,
  previousSpeed: null,
  scenario,
  seed,
  speed,
  state: initialState(),
  world: make({ ...extra, mode, scenario, seed } as WorldOptions),
});

/**
 * Starts an engine run under a profile, the same way in the app and in the exporter: the profile's
 * engine block gives the seed and whether the run mirrors to GitHub, and the world reads its pause
 * points and repository from the profile itself. What the caller picks (a scenario, a seed,
 * mirroring) wins over the profile.
 */
export const startProfileRun = (
  profile: Pick<RunProfile, 'engine' | 'name'>,
  pick: {
    isRealTime?: boolean;
    isReplay?: boolean;
    mirror?: boolean;
    mode: EngineMode;
    scenario?: EngineScenario;
    seed?: number;
    speed: number;
  },
  make: (options: WorldOptions) => World = createWorld,
): EngineRun => ({
  ...startEngine(
    pick.scenario ?? profile.engine?.scenario ?? 'single',
    pick.mode,
    pick.seed ?? profile.engine?.seed ?? DefaultSeed,
    pick.speed,
    make,
    { mirror: pick.mirror ?? profile.engine?.mirror ?? false, profile: profile.name },
  ),
  isRealTime: pick.isRealTime ?? false,
  isReplay: pick.isReplay ?? false,
});

/**
 * Defines the seed a run starts from where neither the presenter nor the profile names one, so a
 * retake plays the same run.
 */
export const DefaultSeed = 7;

/**
 * Whether the world is waiting on a write to GitHub, where the engine says so.
 */
export const syncing = (run: EngineRun): boolean =>
  (run.world as Partial<{ syncing: boolean }>).syncing === true;

/**
 * Moves the run on by `seconds` of display time: the world ticks `seconds × speed`, and each event
 * it returns lands at the display second its own stamp falls on within the step, folded into the
 * board as it lands.
 */
export const stepEngine = (run: EngineRun, seconds: number): EngineRun => {
  if (seconds <= 0 || syncing(run)) {
    return run;
  }
  const fromLog = run.world.time;
  const fromClock = run.clock;
  const events = (run.world.tick(seconds * run.speed) as RunEvent[]).map(withoutMachineIn);
  const clock = fromClock + seconds;
  if (events.length === 0) {
    return { ...run, clock };
  }
  const entries = run.entries.slice();
  let { state } = run;
  for (const event of events) {
    const stamped = Date.parse(event.at);
    const logAt = Number.isFinite(stamped)
      ? Math.max(0, (stamped - EngineEpoch) / 1000)
      : run.world.time;
    const previous = entries[entries.length - 1]?.displayAt ?? 0;
    const displayAt = Math.min(
      clock,
      Math.max(previous, fromClock + (logAt - fromLog) / run.speed),
    );
    entries.push({ displayAt, event, logAt });
    state = reduce(state, event, logAt, displayAt);
  }
  return { ...run, clock, entries, state };
};

/**
 * Tells whether a run has come to rest: every pull request is closed, and no developer waits on
 * their agents. A developer who types again sets it going.
 */
const isAtRest = ({ entries, scenario, state, world }: EngineRun): boolean =>
  talks(scenario)
    ? isSettled(state) &&
      world.developers.every(({ id }) => {
        const turn = entries.findLast(
          ({ event }) => event.kind === 'chat.turn' && event.developer === id,
        )?.event;
        return turn === undefined || ('state' in turn && turn.state === 'yours');
      })
    : world.finished;

/**
 * Returns the run clock the header reads: the world's own seconds, which stand at the last thing
 * that happened once the run has come to rest.
 */
export const engineRunClock = (run: EngineRun): number =>
  isAtRest(run) ? (run.entries.at(-1)?.logAt ?? run.world.time) : run.world.time;

/**
 * Whether the engine can play a scenario: the stub it ships before it is built has no developers.
 */
export const engineReady = (scenario: EngineScenario): boolean => {
  try {
    return createWorld({ mode: 'autonomous', scenario, seed: 1 }).developers.length > 0;
  } catch {
    return false;
  }
};

export interface EngineUi {
  cols: number;
  desk: Desk;
  focused: boolean;
  /**
   * The ACTION panel's form while it is open.
   */
  form?: ActionForm | null;

  /**
   * The pause point the run stands at, if any.
   */
  halt?: null | { pr: null | number; reason: string };
  paused: boolean;
  /**
   * Why the agents cannot go on, said over the footer.
   */
  problem?: null | string;
  profile?: ProfileBadge;
  rows: number;
  selected: null | string;
}

/**
 * Tells whether a run takes a speed: real agents at work keep their own.
 */
export const takesSpeed = ({ isRealTime, isReplay }: EngineRun): boolean => !isRealTime || isReplay;

/**
 * Returns the run at a new speed, remembering the one it left, where it takes one.
 */
export const withSpeed = (run: EngineRun, speed: number): EngineRun =>
  speed === run.speed || !takesSpeed(run) ? run : { ...run, previousSpeed: run.speed, speed };

/**
 * Returns what an engine run really uses, whatever the profile says: the engine's autopilot plays
 * every agent and it simulates CI, and GitHub is real only while the run mirrors to it. Real agents
 * use all the profile names.
 */
export const engineBadge = (
  profile: ProfileBadge,
  { isRealTime, mirror }: EngineRun,
): ProfileBadge =>
  isRealTime
    ? profile
    : {
        ...profile,
        agents: 'scripted',
        ci: 'simulated',
        github: mirror ? 'real' : 'simulated',
      };

/**
 * Tells whether the developers' conversations drive a scenario.
 */
export const talks = (scenario: EngineScenario): boolean => {
  switch (scenario) {
    case 'conversation':
      return true;
    case 'single':
    case 'team':
      return false;
  }
};

/**
 * Defines how the footer names an engine run's mode.
 */
const ModeName = { autonomous: 'ENGINE', manual: 'MANUAL' } as const;

/**
 * Draws one frame of an engine run, through the same screens the replay draws, with the ACTION
 * panel over its corner when open, and otherwise the first ⏸ prompt waiting for an answer on the
 * footer.
 */
export const drawEngine = (run: EngineRun, ui: EngineUi): Grid => {
  const grid = renderShow({
    asked: run.world.prompts().flatMap(({ developer, would }) =>
      ('pr' in would ? [would.pr] : 'prs' in would ? would.prs : []).map(pullRequest => ({
        developer,
        pullRequest,
      })),
    ),
    cols: ui.cols,
    conversation: talks(run.scenario),
    desk: ui.desk,
    display: run.clock,
    displayDuration: run.clock,
    factor: 1,
    focused: ui.focused,
    halt: ui.halt ?? undefined,
    hasSpeed: takesSpeed(run),
    isRealTime: run.isRealTime,
    mode: run.mode,
    paused: ui.paused,
    previousSpeed: run.previousSpeed,
    profile: ui.profile === undefined ? undefined : engineBadge(ui.profile, run),
    rows: ui.rows,
    runClock: engineRunClock(run),
    runDuration: 0,
    selected: ui.selected,
    show: {
      active: 'run',
      at: run.clock,
      // Under way, the run has no known end; once the world finishes, it ends where it stands.
      duration: run.world.finished ? run.clock : 0,
      local: run.clock,
      segments: talks(run.scenario) ? [] : [{ id: 'run', name: ModeName[run.mode] }],
    },
    speed: run.speed,
    state: run.state,
    syncing: syncing(run),
  });
  if (tooSmall(ui.cols, ui.rows)) {
    return grid;
  }
  if (ui.problem !== undefined && ui.problem !== null) {
    grid.put(0, ui.rows - 1, ' '.repeat(ui.cols));
    grid.put(1, ui.rows - 1, fit(`✗ ${ui.problem}`, ui.cols - 2), { bold: true, fg: Palette.red });
  } else if (ui.form !== undefined && ui.form !== null) {
    drawActionPanel(grid, run.world, ui.form, actionRect(ui.cols, ui.rows), run.clock);
  } else if (ui.halt === undefined || ui.halt === null) {
    const prompt = run.world.prompts().at(0);
    if (prompt !== undefined) {
      const y = ui.rows - 1;
      const room = (grid.footerRight ?? ui.cols) - 1;
      grid.put(0, y, ' '.repeat(room));
      // A recorded question was answered already, so it names no keys, nor lists its choices.
      const [asked = ''] = prompt.text.split(/\s+1\. /);
      grid.segments(
        1,
        y,
        (run.isReplay
          ? promptSegments(run.world, { ...prompt, text: asked }, false)
          : promptSegments(run.world, prompt, true)
        ).map(part => ({ ...part, bold: part.bold === true })),
        room - 1,
      );
    }
  }
  return grid;
};

/**
 * The GitHub repository the engine mirrors to, as owner/name, where it names one.
 */
export const engineRepo = (run: EngineRun): null | string => {
  const repo = (run.world as Partial<{ repo: null | string | { name: string; owner: string } }>)
    .repo;
  return repo === undefined || repo === null
    ? null
    : typeof repo === 'string'
      ? repo
      : `${repo.owner}/${repo.name}`;
};

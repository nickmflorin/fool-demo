import type { RunEvent } from './events.ts';
import type { TimedEvent } from './player.ts';
import type { BoardState } from './state.ts';
import type { World, WorldOptions } from '../../sim/index.mts';

import { createWorld } from '../../sim/index.mts';
import type { Desk, ProfileBadge } from './render/context.ts';
import type { Grid } from './render/grid.ts';

import { renderShow } from './render/frame.ts';
import { initialState, reduce } from './state.ts';

export type EngineScenario = WorldOptions['scenario'];
export type EngineMode = WorldOptions['mode'];

/**
 * The run second 0 the engine stamps its events from, per the control contract.
 */
const EngineEpoch = Date.parse('2026-12-11T14:00:00.000Z');

/**
 * A run the simulation engine plays in process. Its display clock is its own: it moves only while the run plays and
 * the world is not waiting on GitHub, so a pause or a slow write never makes the screen jump ahead on resume.
 */
export interface EngineRun {
  /**
   * Display seconds since the run started.
   */
  clock: number;
  entries: TimedEvent[];
  mode: EngineMode;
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
): EngineRun => ({
  clock: 0,
  entries: [],
  mode,
  scenario,
  seed,
  speed,
  state: initialState(),
  world: make({ mode, scenario, seed }),
});

/**
 * Whether the world is waiting on a write to GitHub, where the engine says so.
 */
export const syncing = (run: EngineRun): boolean =>
  (run.world as Partial<{ syncing: boolean }>).syncing === true;

/**
 * Moves the run on by `seconds` of display time: the world ticks `seconds × speed`, and each event it returns lands at
 * the display second its own stamp falls on within the step, folded into the board as it lands.
 */
export const stepEngine = (run: EngineRun, seconds: number): EngineRun => {
  if (seconds <= 0 || syncing(run)) {
    return run;
  }
  const fromLog = run.world.time;
  const fromClock = run.clock;
  const events = run.world.tick(seconds * run.speed) as RunEvent[];
  const clock = fromClock + seconds;
  if (events.length === 0) {
    return { ...run, clock };
  }
  const entries = run.entries.slice();
  let { state } = run;
  for (const event of events) {
    const stamped = Date.parse(event.at);
    const logAt = Number.isFinite(stamped) ? Math.max(0, (stamped - EngineEpoch) / 1000) : run.world.time;
    const previous = entries[entries.length - 1]?.displayAt ?? 0;
    const displayAt = Math.min(clock, Math.max(previous, fromClock + (logAt - fromLog) / run.speed));
    entries.push({ displayAt, event, logAt });
    state = reduce(state, event, logAt, displayAt);
  }
  return { ...run, clock, entries, state };
};

/**
 * The run clock the header reads: the world's own seconds.
 */
export const engineRunClock = (run: EngineRun): number => run.world.time;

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
   * The pause point the run stands at, if any.
   */
  halt?: null | { pr: null | number; reason: string };

  paused: boolean;
  profile?: ProfileBadge;
  rows: number;
  selected: null | string;
}

/**
 * One frame of an engine run, through the same screens the replay draws.
 */
export const drawEngine = (run: EngineRun, ui: EngineUi): Grid =>
  renderShow({
    cols: ui.cols,
    desk: ui.desk,
    display: run.clock,
    displayDuration: run.clock,
    factor: 1,
    focused: ui.focused,
    halt: ui.halt ?? undefined,
    paused: ui.paused,
    profile: ui.profile,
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
      segments: [{ id: 'run', name: run.mode === 'manual' ? 'MANUAL' : 'ENGINE' }],
    },
    speed: run.speed,
    state: run.state,
    syncing: syncing(run),
  });

/**
 * The GitHub repository the engine mirrors to, as owner/name, where it names one.
 */
export const engineRepo = (run: EngineRun): null | string => {
  const repo = (run.world as Partial<{ repo: null | string | { name: string; owner: string } }>).repo;
  return repo === undefined || repo === null
    ? null
    : typeof repo === 'string'
      ? repo
      : `${repo.owner}/${repo.name}`;
};

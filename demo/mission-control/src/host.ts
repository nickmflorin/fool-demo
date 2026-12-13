import type { EngineRun } from './engine.ts';
import type { ActionForm } from './render/action.ts';
import type { Desk } from './render/context.ts';
import type { BoardState } from './state.ts';
import type { Key } from 'ink';

import { engineRunClock, talks, withSpeed } from './engine.ts';
import { formKey } from './render/action.ts';
import { agentsKey } from './render/agents-view.ts';
import { deskKey } from './render/nav.ts';
import { steerTree } from './render/tree.ts';

/**
 * Defines how many run seconds an engine run moves per second on screen: from slowed down for a
 * review to sped up for code.
 */
export const EngineSpeeds: readonly number[] = [1, 6, 20, 60];

/**
 * Defines what a run holds to stop at its pause points: the one it stands at, and the last one it
 * has already stopped at.
 */
export interface Halting {
  halt: null | { pr: null | number; reason: string };
  seenPause: number;
}

/**
 * Defines a run on screen as the timer moves it: its desk, whether it is paused, and the pause
 * point it stands at.
 */
export interface HostView extends Halting {
  desk: Desk;
  /**
   * The display time a live run was held at, where the host is a live run.
   */
  held?: number;
  paused: boolean;
}

export interface EngineHost extends HostView {
  focused: boolean;
  /**
   * The ACTION panel's form, kept while the panel is closed so it opens where it was left.
   */
  form: ActionForm;
  /**
   * Whether the ACTION panel is open.
   */
  formOpen: boolean;
  run: EngineRun;
  selected: null | string;
}

/**
 * Moves a shown run one tick, as the app's timer and the frame exporter both do: the work tree
 * steers to the busiest developer, and a pause point the run has just reached stops it there, to
 * show the moment on GitHub.
 */
export const tickView = (on: HostView, state: BoardState, display: number): void => {
  on.desk.tree = steerTree(on.desk.tree, state.tree, display);
  const point = state.pausePoint;
  if (point !== null && point.display > on.seenPause) {
    on.seenPause = point.display;
    on.halt = { pr: point.pr, reason: point.reason };
    if ('held' in on) {
      on.held = display;
    }
    on.paused = true;
  }
};

/**
 * Returns the speed one step up or down from another, which stays where it is at either end.
 */
const nextSpeed = (speed: number, step: -1 | 1): number =>
  EngineSpeeds.at(Math.max(0, EngineSpeeds.indexOf(speed) + step)) ?? speed;

/**
 * Handles one key in an engine run, for the app and for an export's key cues alike, and returns
 * whether the key leaves the run or means nothing here, which the caller handles.
 */
export const engineKey = (
  engine: EngineHost,
  input: string,
  key: Key,
  cols: number,
  rows: number,
): 'handled' | 'out' | 'unhandled' => {
  const letter = input.toLowerCase();
  const { world } = engine.run;
  const prompt = world.prompts().at(0);
  // A ⏸ prompt takes y, a and n first, panel open or not, so a stays "always" while one waits.
  if (prompt !== undefined && (letter === 'y' || letter === 'a' || letter === 'n')) {
    world.answer(prompt.id, letter === 'y' ? 'once' : letter === 'a' ? 'always' : 'no');
    return 'handled';
  }
  /* What the developers ask for in their conversations is all a conversation run does: it has no
     form to pick an action from and no autopilot to switch. */
  const picks = !talks(engine.run.scenario);
  if (picks && (letter === 'a' || letter === 'x')) {
    engine.formOpen = !engine.formOpen;
    return 'handled';
  }
  const passes = letter === 'p' || input === '+' || input === '=' || input === '-' || input === '_';
  if (engine.formOpen && !passes) {
    const result = formKey(world, engine.form, input, key);
    engine.form = result.form;
    if (result.close === true) {
      engine.formOpen = false;
    }
    return 'handled';
  }
  if (letter === 'q') {
    return 'out';
  }
  if (input === ' ') {
    engine.paused = !engine.paused;
    engine.halt = null;
    return 'handled';
  }
  if (
    !engine.run.isRealTime &&
    (input === '+' || input === '=' || input === '-' || input === '_')
  ) {
    engine.run = withSpeed(
      engine.run,
      nextSpeed(engine.run.speed, input === '-' || input === '_' ? -1 : 1),
    );
    return 'handled';
  }
  if (picks && letter === 'p') {
    const mode = engine.run.mode === 'manual' ? 'autonomous' : 'manual';
    engine.run.world.setMode(mode);
    // A developer at the wheel works in real time, so manual starts at ×1; +/- still change it.
    engine.run = withSpeed({ ...engine.run, mode }, mode === 'manual' ? 1 : engine.run.speed);
    return 'handled';
  }
  switch (engine.desk.view) {
    case 'agents':
      return agentsKey(
        {
          cols,
          desk: engine.desk,
          display: engine.run.clock,
          rows,
          runClock: engineRunClock(engine.run),
          state: engine.run.state,
        },
        input,
        key,
      );
    case 'panels':
      break;
  }
  return deskKey(engine, input, key, engine.run.state, engine.run.clock, cols, rows);
};

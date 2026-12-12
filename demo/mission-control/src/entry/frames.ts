import type { ProfileBadge } from '../render/context.ts';
import type { Grid } from '../render/grid.ts';

import { drawEngine, stepEngine } from '../engine.ts';

import { entryKey, tickEntry } from './host.ts';
import { loadPreset } from './presets.ts';
import { drawConversation, flipView, startConversation } from './session.ts';

const NoKey = {
  backspace: false,
  capsLock: false,
  ctrl: false,
  delete: false,
  downArrow: false,
  end: false,
  escape: false,
  home: false,
  hyper: false,
  leftArrow: false,
  meta: false,
  numLock: false,
  pageDown: false,
  pageUp: false,
  return: false,
  rightArrow: false,
  shift: false,
  super: false,
  tab: false,
  upArrow: false,
};

const StepSeconds = 0.1;

/**
 * Defines how long a question stands on screen before the snapshot's presenter answers it.
 */
const AnswerSeconds = 4;

/**
 * Draws a conversation run some seconds after the presenter set both developers of a preset typing,
 * with each question answered yes a few seconds after it is asked, so a frame is the same every
 * time it is drawn.
 */
export const entryFrameAt = (
  preset: string,
  at: number,
  size: { cols: number; profile: ProfileBadge; rows: number },
  view: 'panels' | 'tiles' = 'tiles',
): Grid => {
  const session = startConversation({ agents: 'scripted', name: 'dev' }, loadPreset(preset));
  if (session === null) {
    throw new Error('A scripted profile opens on its conversations.');
  }
  const asked = new Map<string, number>();
  for (let now = 0; now <= at; now += StepSeconds) {
    for (const [index, tile] of session.entry.tiles.entries()) {
      // Each tile's first key comes a second after the one before, as a presenter moves along them.
      if (tile.turns.length > 0 && tile.typing === null && now >= 1 + index) {
        session.entry.focus = index;
        entryKey(session.entry, session.world, 'p', NoKey, now, size.rows);
      }
    }
    for (const { id } of session.world.prompts()) {
      asked.set(id, asked.get(id) ?? now);
      if (now - (asked.get(id) ?? now) >= AnswerSeconds) {
        session.world.answer(id, 'once');
      }
    }
    session.engine.run = stepEngine(session.engine.run, StepSeconds);
    tickEntry(session.entry, session.world, session.engine.run.entries, now);
  }
  session.entry.focus = 0;
  switch (view) {
    case 'panels':
      flipView(session);
      return drawEngine(session.engine.run, {
        ...size,
        desk: session.engine.desk,
        focused: false,
        paused: false,
        selected: null,
      });
    case 'tiles':
      return drawConversation(session, { ...size, now: at });
  }
};

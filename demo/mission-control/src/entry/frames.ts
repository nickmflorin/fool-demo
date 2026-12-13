import type { ProfileBadge } from '../render/context.ts';
import type { Grid } from '../render/grid.ts';

import { drawEngine, stepEngine } from '../engine.ts';

import { createPresenter } from './presenter.ts';
import { loadPreset } from './presets.ts';
import { drawConversation, flipView, startConversation, tickConversation } from './session.ts';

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
  view: 'agents' | 'panels' | 'tiles' = 'tiles',
): Grid => {
  const session = startConversation({ agents: 'scripted', name: 'dev' }, loadPreset(preset));
  if (session === null) {
    throw new Error('A scripted profile opens on its conversations.');
  }
  const present = createPresenter(session, { answerAfter: AnswerSeconds });
  for (let now = 0; now <= at; now += StepSeconds) {
    present(now);
    session.engine.run = stepEngine(session.engine.run, StepSeconds);
    tickConversation(session, now);
  }
  session.entry.focus = 0;
  switch (view) {
    case 'agents':
    case 'panels':
      flipView(session);
      session.engine.desk.view = view;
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

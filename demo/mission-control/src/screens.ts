import type { Command } from './control/contract.ts';
import type { ControlRun } from './control/state.ts';
import type { MenuQuestion } from './menu.ts';
import type { TimelineOptions } from './player.ts';
import type { RunProfile } from './profiles.ts';
import type { Desk, FrameContext, PanelId } from './render/context.ts';
import type { ControlPhase } from './render/control.ts';
import type { Grid } from './render/grid.ts';
import type { Show } from './segments.ts';

import { fakeExpectedSteps, fakeLines, fakeStatus } from './control/fake.ts';
import { applyLine, startRun } from './control/state.ts';
import { entryFrameAt } from './entry/frames.ts';
import { drawLive, liveFrameAt, startLive } from './live.ts';
import { menuItems, menuQuestion, startQuestion } from './menu.ts';
import { buildTimeline, loadLog } from './player.ts';
import { BuiltInProfiles } from './profiles.ts';
import { initialDesk } from './render/context.ts';
import { renderControl } from './render/control.ts';
import { panelTabs } from './render/desk.ts';
import { drawMenu } from './render/menu.ts';
import { defaultLiveFile, defaultRecording } from './scenarios.ts';
import { buildShow, showTimeOf } from './segments.ts';
import { drawShow, stateAt } from './show.ts';

export const ScreenNames = [
  'menu',
  'menu-live',
  'menu-again',
  'menu-start',
  'open-live',
  'seed',
  'seed-confirm-real',
  'reset-confirm',
  'reset',
  'flow',
  'board',
  'max-tree',
  'max-story',
  'max-pulls',
  'max-rules',
  'max-code',
  'max-reviews',
  'max-ci',
  'end',
  'live',
  'live-board',
  'live-waiting',
  'entry',
  'entry-agents',
  'entry-plan',
  'entry-panels',
] as const;

export type ScreenName = (typeof ScreenNames)[number];

export interface ScreenOptions {
  /**
   * Seconds into the screen. For the run screens and `summary` it is the log's display clock, so 30
   * is beat 30.
   */
  at: null | number;
  cols: number;
  /**
   * The log a run screen plays.
   */
  file: null | string;
  /**
   * The agent the inspector and the code pipeline show.
   */
  focus: null | string;
  /**
   * The panel with focus, and the tab open in it.
   */
  panel?: PanelId;
  /**
   * The active run profile; the first built-in one when unset.
   */
  profile?: RunProfile;
  rows: number;
  seeded: boolean;
  tab?: number;
  timeline: TimelineOptions;
}

const profileOf = (options: ScreenOptions): RunProfile => {
  const profile = options.profile ?? BuiltInProfiles.at(0);
  if (profile === undefined) {
    throw new Error('demo/profiles holds no profile.');
  }
  return profile;
};

const badgeOf = (options: ScreenOptions) => ({
  agents: profileOf(options).agents,
  ci: profileOf(options).ci,
  github: profileOf(options).github,
  name: profileOf(options).name,
});

const StandIn = { name: 'built-in stand-in', standIn: true };

/**
 * Replays the stand-in's command to a moment, so a snapshot shows the same checklist the live
 * screen would.
 */
export const scriptedRun = (
  command: Command,
  seeded: boolean,
  yes: boolean,
  at: number,
): { endedAt: null | number; phase: ControlPhase; run: ControlRun } => {
  let run = startRun(fakeExpectedSteps(command));
  let endedAt: null | number = null;
  for (const { at: when, line } of fakeLines(command, seeded, yes)) {
    if (when > at) {
      break;
    }
    // The plan's own `done` ends a reset without --yes, which still waits for the confirmation.
    if (!yes && run.plan !== null && line.kind === 'done') {
      continue;
    }
    run = applyLine(run, line, when);
    if (line.kind === 'done' || line.kind === 'failed') {
      endedAt = when;
    }
  }
  const phase: ControlPhase =
    run.failed === null
      ? run.done === null
        ? command === 'reset' && !yes
          ? run.plan === null
            ? 'planning'
            : 'confirm'
          : 'running'
        : 'done'
      : 'failed';
  return { endedAt, phase, run };
};

export const loadShow = (file: string, options: TimelineOptions): Show =>
  buildShow(buildTimeline(loadLog(file), options));

/**
 * Builds the desk a snapshot shows: the panel named by `--panel` focused, maximized for a `max-`
 * screen, with `--tab` open in it.
 */
const deskOf = (name: string, options: ScreenOptions): Desk => {
  const max = name.startsWith('max-')
    ? (name.slice(4) as PanelId)
    : name === 'board'
      ? 'pulls'
      : null;
  const focus = max ?? options.panel ?? 'tree';
  return {
    ...initialDesk(),
    focus,
    level: max === null ? 'grid' : options.tab === undefined ? 'panel' : 'detail',
    tabs: options.tab === undefined ? {} : { [focus]: options.tab },
  };
};

const runScreen = (name: ScreenName, options: ScreenOptions): Grid => {
  const file = options.file ?? defaultRecording;
  const show = loadShow(file, options.timeline);
  // `end` is the run's last frame, where playback stops.
  const at = showTimeOf(show, options.at ?? (name === 'end' ? show.timeline.displayDuration : 30));
  const state = stateAt(show, at);
  const desk = deskOf(name, options);
  if (options.tab !== undefined) {
    // A tab past the last is an error, never a silent fallback to another tab.
    const tabs = panelTabs(desk.focus, {
      cols: options.cols,
      desk,
      display: at,
      rows: options.rows,
      state,
    } as FrameContext);
    if (options.tab < 0 || options.tab >= tabs.length) {
      throw new Error(
        `--tab ${options.tab} is past the last tab of ${desk.focus}: ` +
          tabs.map((tab, index) => `${index} ${tab.label}`).join(', '),
      );
    }
  }
  return drawShow(show, state, at, {
    cols: options.cols,
    desk,
    focused: options.focus !== null,
    paused: false,
    profile: badgeOf(options),
    rows: options.rows,
    selected: options.focus,
    speed: 1,
  });
};

const entryScreen = (
  preset: string,
  options: ScreenOptions,
  view: 'agents' | 'panels' | 'tiles' = 'tiles',
): Grid =>
  entryFrameAt(
    preset,
    options.at ?? 30,
    { cols: options.cols, profile: badgeOf(options), rows: options.rows },
    view,
  );

/**
 * Draws the menu over the screen a mode opens on, with the other mode to switch to.
 */
const menuScreen = (
  behind: ScreenName,
  agents: RunProfile['agents'],
  other: RunProfile['agents'],
  options: ScreenOptions,
  question: MenuQuestion | null = null,
): Grid => {
  const profileWith = (wanted: RunProfile['agents']): RunProfile =>
    BuiltInProfiles.find(candidate => candidate.agents === wanted) ?? profileOf(options);

  const profile = profileWith(agents);
  const grid = renderScreen(behind, { ...options, profile });
  drawMenu(grid, {
    github: profile.github,
    index: 0,
    isStandIn: false,
    items: menuItems({
      isAlone: false,
      mouse: true,
      next: profileWith(other),
      profile,
    }),
    note: '',
    question,
    repository: fakeStatus(options.seeded),
  });
  return grid;
};

/**
 * Draws any screen of the app at a given moment. The snapshot command and the frame check both
 * draw through it.
 */
export const renderScreen = (name: ScreenName, options: ScreenOptions): Grid => {
  const { cols, rows } = options;
  switch (name) {
    case 'board':
    case 'end':
    case 'flow':
    case 'max-ci':
    case 'max-code':
    case 'max-pulls':
    case 'max-reviews':
    case 'max-rules':
    case 'max-story':
    case 'max-tree':
      return runScreen(name, options);
    case 'entry':
      return entryScreen('1', options);
    case 'entry-agents':
      return entryScreen('1', options, 'agents');
    case 'entry-panels':
      return entryScreen('1', options, 'panels');
    case 'entry-plan':
      return entryScreen('2', options);
    case 'live':
    case 'live-board': {
      const file = options.file ?? defaultRecording;
      const show = loadShow(file, options.timeline);
      return liveFrameAt(show.timeline.entries, options.at ?? 30, {
        cols,
        desk: deskOf(name === 'live-board' ? 'board' : 'desk', options),
        focused: options.focus !== null,
        paused: false,
        profile: badgeOf(options),
        rows,
        selected: options.focus,
      });
    }
    case 'live-waiting':
      return drawLive(startLive(options.file ?? defaultLiveFile), options.at ?? 1, {
        cols,
        desk: initialDesk(),
        focused: false,
        paused: false,
        profile: badgeOf(options),
        rows,
        selected: null,
      });
    case 'menu':
      return menuScreen('entry', 'scripted', 'live', options);
    case 'menu-again':
      return menuScreen(
        'entry',
        'scripted',
        'live',
        options,
        menuQuestion('again', {
          isRehearsal: false,
          isUnderWay: true,
          originOf: () => null,
          profile: profileOf(options),
          resetsNext: false,
        }),
      );
    case 'menu-live':
      return menuScreen('entry', 'live', 'scripted', options);
    case 'menu-start':
      return menuScreen(
        'entry',
        'live',
        'scripted',
        options,
        startQuestion({ isRehearsal: false, originOf: () => 'owner/repository' }),
      );
    case 'open-live': {
      const at = options.at ?? 1.4;
      const { endedAt, run } = scriptedRun('reset', true, true, at);
      return renderControl({
        cols,
        command: 'open',
        control: StandIn,
        endedAt,
        phase: 'running',
        profile: badgeOf(options),
        rows,
        run: { ...run, done: null, plan: null },
        time: at,
      });
    }
    case 'reset': {
      const at = options.at ?? 2.2;
      return renderControl({
        cols,
        command: 'reset',
        control: StandIn,
        profile: badgeOf(options),
        rows,
        time: at,
        ...scriptedRun('reset', true, true, at),
      });
    }
    case 'reset-confirm': {
      const at = options.at ?? 1;
      return renderControl({
        cols,
        command: 'reset',
        control: StandIn,
        profile: badgeOf(options),
        rows,
        time: at,
        ...scriptedRun('reset', true, false, at),
      });
    }
    case 'seed': {
      const at = options.at ?? 3.4;
      return renderControl({
        cols,
        command: 'seed',
        control: StandIn,
        profile: badgeOf(options),
        rows,
        time: at,
        ...scriptedRun('seed', options.seeded, true, at),
      });
    }
    case 'seed-confirm-real': {
      const at = options.at ?? 1;
      return renderControl({
        cols,
        command: 'seed',
        control: StandIn,
        endedAt: null,
        phase: 'confirm',
        profile: { github: 'real', name: 'live' },
        rows,
        run: startRun(fakeExpectedSteps('seed')),
        time: at,
      });
    }
  }
};

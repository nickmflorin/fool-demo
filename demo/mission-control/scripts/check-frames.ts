import type { Desk } from '../src/render/context.ts';
import type { Grid } from '../src/render/grid.ts';
import type { ScreenName, ScreenOptions } from '../src/screens.ts';

import { fakeLines } from '../src/control/fake.ts';
import { drawEngine, startEngine, stepEngine } from '../src/engine.ts';
import { liveFrameAt } from '../src/live.ts';
import { lastIndexAtOrBefore } from '../src/player.ts';
import { BuiltInProfiles } from '../src/profiles.ts';
import { initialForm } from '../src/render/action.ts';
import { initialDesk, initialTreeView, PanelIds } from '../src/render/context.ts';
import { availableScenarios } from '../src/scenarios.ts';
import { loadShow, renderScreen } from '../src/screens.ts';
import { locate } from '../src/segments.ts';
import { drawShow } from '../src/show.ts';
import { foldEntries, initialState } from '../src/state.ts';

/**
 * Defines the sizes every screen is drawn at, live ones included, where each frame must be exactly
 * the size asked for, with no stray control bytes.
 */
const Sizes = [
  [220, 64],
  [200, 58],
  [150, 42],
  [150, 41],
  [200, 55],
  [120, 42],
  [120, 36],
  [118, 34],
  [100, 30],
  [60, 20],
] as const;

const timeline = { duration: 55, maxGap: 3, speed: 1 };
let frames = 0;
let failures = 0;

const check = (grid: Grid, cols: number, rows: number, what: string): void => {
  frames += 1;
  const lines = grid.toPlain().split('\n');
  const bad = lines.filter(line => Array.from(line).length !== cols || /[\n\r\t\x1b]/.test(line));
  if (lines.length !== rows || bad.length > 0) {
    failures += 1;
    process.stdout.write(
      `${cols}x${rows} ${what}: ${lines.length} rows, ${bad.length} bad lines\n`,
    );
  }
};

const files =
  process.argv.slice(2).length > 0
    ? process.argv.slice(2)
    : availableScenarios()
        .filter(scenario => scenario.engine === undefined)
        .map(scenario => scenario.file);
if (files.length === 0) {
  process.stdout.write(
    'No log to check: run `yarn workspace @larder/demo mission-control:scenario` first.\n',
  );
  process.exit(1);
}

for (const [cols, rows] of Sizes) {
  const base: ScreenOptions = {
    at: null,
    cols,
    file: null,
    focus: null,
    rows,
    seeded: false,
    timeline,
  };
  const still = (name: ScreenName, options: Partial<ScreenOptions>, what: string): void =>
    check(renderScreen(name, { ...base, ...options }), cols, rows, what);

  for (const seeded of [false, true]) {
    for (let at = 0; at <= 4; at += 0.5) {
      still('home', { at, seeded }, `home at ${at}`);
    }
    still('scenarios', { seeded }, 'scenarios');
    const seedEnd = Math.max(...fakeLines('seed', seeded, true).map(line => line.at)) + 2;
    for (let at = 0; at <= seedEnd; at += 0.2) {
      still('seed', { at, seeded }, `seed at ${at.toFixed(1)}`);
    }
  }
  for (let at = 0; at <= 2; at += 0.2) {
    still('reset-confirm', { at }, `reset-confirm at ${at.toFixed(1)}`);
  }
  // Every built-in profile in the header, and the screens that pick, write and warn about one.
  for (const profile of BuiltInProfiles) {
    still('home', { profile }, `home under ${profile.name}`);
    still('profiles', { profile }, `profiles under ${profile.name}`);
    still('profile-new', { profile }, `profile-new from ${profile.name}`);
    still('reset-confirm', { at: 1, profile }, `reset-confirm under ${profile.name}`);
  }
  for (let at = 0; at <= 2; at += 0.5) {
    still('seed-confirm-real', { at }, `seed-confirm-real at ${at}`);
  }
  const resetEnd = Math.max(...fakeLines('reset', true, true).map(line => line.at)) + 2;
  for (let at = 0; at <= resetEnd; at += 0.2) {
    still('reset', { at }, `reset at ${at.toFixed(1)}`);
  }

  for (let at = 0; at <= 2; at += 0.5) {
    still('live-waiting', { at }, `live-waiting at ${at}`);
  }
  // The conversations, as prompts type, questions wait and work runs.
  for (const name of ['entry', 'entry-panels', 'entry-plan'] as const) {
    for (const at of [0, 3, 14, 20, 60]) {
      still(name, { at }, `${name} at ${at}`);
    }
  }
  const desks: [string, Desk][] = [
    ['desk', initialDesk()],
    [
      'tabs',
      {
        ...initialDesk(),
        focus: 'code',
        seek: { delta: -5 },
        tabs: { ci: 3, code: 2, pulls: 1, reviews: 0, tree: 1 },
      },
    ],
    // Every panel open, and every panel's first row open, so each level is drawn at every size.
    ...PanelIds.map((id): [string, Desk] => [
      `max-${id}`,
      { ...initialDesk(), focus: id, level: 'panel' },
    ]),
    ...PanelIds.map((id): [string, Desk] => [
      `open-${id}`,
      { ...initialDesk(), focus: id, item: 0, level: 'detail', tabs: { [id]: 1 } },
    ]),
    /* The work tree scrolled away from the most active node, every developer's tab, and the All
       tab. */
    [
      'tree-scrolled',
      {
        ...initialDesk(),
        level: 'panel',
        tree: { ...initialTreeView(), follow: false, top: 4 },
      },
    ],
    ...[0, 1, 2, 3, 4].map((tab): [string, Desk] => [
      `tree-tab-${tab}`,
      { ...initialDesk(), tabs: { tree: tab } },
    ]),
  ];
  for (const file of files) {
    const show = loadShow(file, timeline);
    const name = file.split('/').pop() ?? file;
    for (const [view, desk] of desks) {
      for (let at = 0; at <= show.timeline.displayDuration + 8; at += view === 'desk' ? 0.5 : 2) {
        const ui = { cols, desk, focused: false, paused: false, rows, selected: null };
        check(
          liveFrameAt(show.timeline.entries, at, ui),
          cols,
          rows,
          `${name} live ${view} at ${at.toFixed(1)}`,
        );
      }
    }
    for (const [view, desk] of desks) {
      let fold = { count: 0, state: initialState() };
      for (let at = 0; at <= show.duration + 3; at += view === 'desk' ? 0.25 : 1) {
        const { display } = locate(show, at);
        const count = lastIndexAtOrBefore(show.timeline, display) + 1;
        fold = { count, state: foldEntries(show.timeline.entries, count, fold.state, fold.count) };
        const ui = { cols, desk, focused: false, paused: false, rows, selected: null, speed: 1 };
        check(
          drawShow(show, fold.state, at, ui),
          cols,
          rows,
          `${name} ${view} at ${at.toFixed(2)}`,
        );
        if (view === 'desk' && at % 1 === 0) {
          for (const agent of fold.state.agents.filter(row => row.finished === null).slice(0, 3)) {
            check(
              drawShow(show, fold.state, at, { ...ui, focused: true, selected: agent.id }),
              cols,
              rows,
              `${name} focus ${agent.id} at ${at.toFixed(2)}`,
            );
          }
        }
      }
    }
  }
}
/* Each engine scenario, ticked at a fixed step so the frames are the same every check, on the grid
   and with the tree open; before the engine is built it is the empty run. */
let engineRuns = 0;
for (const scenario of ['single', 'team'] as const) {
  for (const [cols, rows] of Sizes) {
    let run = startEngine(scenario, 'autonomous', 7, 20);
    const desks: [string, Desk][] = [
      ['desk', initialDesk()],
      ['tree', { ...initialDesk(), level: 'panel' }],
    ];
    for (let step = 0; step <= 240 && !(run.world.finished && step > 0); step += 1) {
      for (const [view, desk] of desks) {
        check(
          drawEngine(run, { cols, desk, focused: false, paused: false, rows, selected: null }),
          cols,
          rows,
          `engine ${scenario} ${view} at ${run.clock.toFixed(1)}`,
        );
      }
      if (step % 20 === 0) {
        const halt = { pr: 27, reason: 'review posted by the teammate, three comments' };
        check(
          drawEngine(run, {
            cols,
            desk: initialDesk(),
            focused: false,
            halt,
            paused: true,
            rows,
            selected: null,
          }),
          cols,
          rows,
          `engine ${scenario} paused at ${run.clock.toFixed(1)}`,
        );
        check(
          drawEngine(run, {
            cols,
            desk: initialDesk(),
            focused: false,
            form: initialForm(),
            paused: false,
            rows,
            selected: null,
          }),
          cols,
          rows,
          `engine ${scenario} action panel at ${run.clock.toFixed(1)}`,
        );
      }
      run = stepEngine(run, 0.5);
    }
    engineRuns += 1;
  }
}
process.stdout.write(
  `${frames} frames drawn at ${Sizes.length} sizes for ${files.length} logs and ` +
    `${engineRuns / Sizes.length} engine runs, ${failures} bad frames\n`,
);
process.exit(failures > 0 ? 1 : 0);

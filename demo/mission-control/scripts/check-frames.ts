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
 * Defines the terminal sizes every screen is drawn at, live ones included. Each frame is checked to
 * be exactly the size asked for, with no stray control bytes.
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

/**
 * Defines how many moments of each run are drawn, so the check takes the same time however long a
 * recording is. The grid gets the most, since it shows everything at once; each other view, at
 * every size, gets a few.
 */
const Samples = { engine: 30, grid: 24, live: 6, liveView: 2, view: 5 } as const;

/**
 * Spreads a number of moments over a run, its first and last always among them.
 */
const momentsOf = (end: number, count: number): number[] =>
  Array.from({ length: count }, (_moment, index) => (end * index) / Math.max(1, count - 1));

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
  // The work tree scrolled away from the most active node, every developer's tab, and the All tab.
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
  // The run is folded once, and every view and size is drawn from the same moment.
  const last = show.duration + 3;
  const moments = [
    ...momentsOf(last, Samples.grid).map(at => ({ at, isGrid: true })),
    ...momentsOf(last, Samples.view).map(at => ({ at, isGrid: false })),
  ].sort((a, b) => a.at - b.at);
  let fold = { count: 0, state: initialState() };
  for (const { at, isGrid } of moments) {
    const count = lastIndexAtOrBefore(show.timeline, locate(show, at).display) + 1;
    fold = { count, state: foldEntries(show.timeline.entries, count, fold.state, fold.count) };
    const running = fold.state.agents.find(agent => agent.finished === null);
    for (const [cols, rows] of Sizes) {
      for (const [view, desk] of desks.filter(([id]) => (id === 'desk') === isGrid)) {
        const ui = { cols, desk, focused: false, paused: false, rows, selected: null, speed: 1 };
        const what = `${name} ${view} at ${at.toFixed(2)}`;
        check(drawShow(show, fold.state, at, ui), cols, rows, what);
        if (isGrid && running !== undefined) {
          const focused = { ...ui, focused: true, selected: running.id };
          check(
            drawShow(show, fold.state, at, focused),
            cols,
            rows,
            `${what}, focus ${running.id}`,
          );
        }
      }
    }
  }
  for (const [view, desk] of desks) {
    const count = view === 'desk' ? Samples.live : Samples.liveView;
    for (const at of momentsOf(show.timeline.displayDuration + 8, count)) {
      for (const [cols, rows] of Sizes) {
        const ui = { cols, desk, focused: false, paused: false, rows, selected: null };
        check(
          liveFrameAt(show.timeline.entries, at, ui),
          cols,
          rows,
          `${name} live ${view} at ${at.toFixed(1)}`,
        );
      }
    }
  }
}

/**
 * Defines the engine runs checked. A manual run waits for the presenter, so it is stepped only far
 * enough to show its questions.
 */
const EngineRuns = [
  { limit: Infinity, mode: 'autonomous', scenario: 'single' },
  { limit: Infinity, mode: 'autonomous', scenario: 'team' },
  { limit: 40, mode: 'manual', scenario: 'single' },
  { limit: 40, mode: 'manual', scenario: 'team' },
] as const;

const EngineStepSeconds = 0.5;
const EngineSpeed = 60;

const engineDesks: [string, Desk][] = [
  ['desk', initialDesk()],
  ['tree', { ...initialDesk(), level: 'panel' }],
  ['chart', { ...initialDesk(), focus: 'chart', level: 'panel' }],
  ['flow', { ...initialDesk(), focus: 'flow', level: 'panel' }],
];

for (const { limit, mode, scenario } of EngineRuns) {
  const start = (): ReturnType<typeof startEngine> => startEngine(scenario, mode, 7, EngineSpeed);
  // A run says how long it is only by playing out, so it is played once to count its steps.
  let steps = 0;
  for (let run = start(); steps < limit && !(steps > 0 && run.world.finished); steps += 1) {
    run = stepEngine(run, EngineStepSeconds);
  }
  const drawn = new Set(momentsOf(steps, Samples.engine).map(Math.round));
  let run = start();
  for (let step = 0; step <= steps; step += 1) {
    if (drawn.has(step)) {
      for (const [cols, rows] of Sizes) {
        const ui = { cols, focused: false, paused: false, rows, selected: null };
        const what = `engine ${scenario} ${mode} at ${run.clock.toFixed(1)}`;
        for (const [view, desk] of engineDesks) {
          check(drawEngine(run, { ...ui, desk }), cols, rows, `${what}, ${view}`);
        }
        const halt = { pr: 27, reason: 'review posted by the teammate, three comments' };
        const desk = initialDesk();
        check(drawEngine(run, { ...ui, desk, halt, paused: true }), cols, rows, `${what}, paused`);
        check(
          drawEngine(run, { ...ui, desk, form: initialForm() }),
          cols,
          rows,
          `${what}, action panel`,
        );
      }
    }
    run = stepEngine(run, EngineStepSeconds);
  }
}
process.stdout.write(
  [
    `${frames} frames sampled at ${Sizes.length} sizes:`,
    `${Samples.grid} moments of the grid and ${Samples.view} of each other view`,
    `in each of ${files.length} logs,`,
    `and ${Samples.engine} moments of each of ${EngineRuns.length} engine runs;`,
    `${failures} bad frames\n`,
  ].join(' '),
);
process.exit(failures > 0 ? 1 : 0);

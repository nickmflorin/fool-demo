import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';

import { render } from 'ink';
import { mainCheckoutOf, workTreeRootOf } from '@tooling/github/checkouts';

import type { Preset } from './entry/presets.ts';
import type { MouseEvent } from './mouse.ts';
import type { PanelId } from './render/context.ts';
import type { ScreenName } from './screens.ts';

import { createLiveAgents } from './agents/live.ts';
import { createRealSource } from './agents/real.ts';
import { createStandInSource } from './agents/stand-in.ts';
import { App } from './app.tsx';
import { createFakeControl } from './control/fake.ts';
import { createScenarioControl } from './control/real.ts';
import { loadPreset } from './entry/presets.ts';
import { encodePng } from './export/png.ts';
import { Rasterizer } from './export/raster.ts';
import { mouseStdin } from './mouse.ts';
import { BuiltInProfiles, fileProfiles } from './profiles.ts';
import { PanelIds } from './render/context.ts';
import { defaultLiveFile, engineScenario, scenarioFor } from './scenarios.ts';
import { Screen } from './screen.ts';
import { renderScreen, ScreenNames } from './screens.ts';

const usage = `Usage:
  mission-control                          open the developers' conversations
                                           (\`yarn workspace @larder/demo start\`)
  mission-control replay <file.jsonl>      play one log straight away; q quits
  mission-control engine <autonomous|manual>
                                           play the run with no conversations; q quits
  mission-control live [file.jsonl]        follow a log as another process writes it
                                           (default recordings/live.jsonl)
  mission-control snapshot <screen> [file.jsonl] [--at <seconds>]
                                           [--columns 150] [--rows 42] [--focus <agent id>]
                                           [--panel <panel>] [--tab <n>] [--profile <name>]
                                           [--seeded] [--ansi] [--png <file>]
      screens: ${ScreenNames.join(', ')}
      \`snapshot <file.jsonl> --at 30\` is the flow map of that log

  Shared: [--fake] keeps the stand-in for Seed, Reset, status and the live agents
          [--keep-board] leaves the board as it is when LIVE opens
          [--profiles <dir>] [--duration 55] [--max-gap 3] [--speed <x>]`;

const fail = (message: string): never => {
  process.stderr.write(`${message}\n\n${usage}\n`);
  process.exit(2);
};

const Switches = new Set(['ansi', 'fake', 'help', 'keep-board', 'seeded']);

const parse = (argv: string[]) => {
  const positional: string[] = [];
  const flags = new Map<string, string>();
  const switches = new Set<string>();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv.at(index) ?? '';
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const [name, inline] = arg.slice(2).split('=', 2) as [string, string | undefined];
    if (Switches.has(name)) {
      switches.add(name);
      continue;
    }
    const value = inline ?? argv.at(index + 1) ?? fail(`--${name} needs a value`);
    if (inline === undefined) {
      index += 1;
    }
    flags.set(name, value);
  }
  const number = (name: string): null | number => {
    const value = flags.get(name);
    if (value === undefined) {
      return null;
    }
    const parsed = Number.parseFloat(value.replace(/s$/, ''));
    if (!Number.isFinite(parsed)) {
      fail(`--${name} takes a number, got ${value}`);
    }
    return parsed;
  };
  const speed = number('speed');
  return {
    flags,
    number,
    positional,
    switches,
    timeline: {
      duration: speed !== null && !flags.has('duration') ? null : (number('duration') ?? 55),
      maxGap: number('max-gap') ?? 3,
      speed: speed ?? 1,
    },
  };
};

const args = parse(process.argv.slice(2));
/**
 * Defines the repository root this checkout is, and the main checkout, which keeps the shared
 * `active` profile pointer.
 */
const repoRoot = workTreeRootOf(fileURLToPath(new URL('.', import.meta.url)));
const mainRoot = mainCheckoutOf(repoRoot) ?? repoRoot;
/**
 * Defines the one folder `--profiles <dir>` keeps the profiles and the pointer in, so a rehearsal
 * or a test never writes the shared pointer.
 */
const profileDir = args.flags.get('profiles');
const profiles =
  profileDir === undefined
    ? fileProfiles(undefined, join(mainRoot, 'demo', 'profiles'))
    : fileProfiles(profileDir, profileDir);
/**
 * The real scenario command, run under the active profile; the built-in stand-in under `--fake`.
 */
const control = args.switches.has('fake')
  ? createFakeControl()
  : createScenarioControl(repoRoot, () => profiles.active());
/* eslint-disable-next-line larder/no-process-env -- the one read of the process environment, which
   the live sessions' programs are found through. */
const environment = process.env;
/**
 * Defines the agents LIVE talks to: real ones, or under `--fake` a stand-in that starts none.
 */
const liveSource = args.switches.has('fake')
  ? createStandInSource()
  : createRealSource({ environment, profile: () => profiles.active(), repoRoot });
const liveAgents = createLiveAgents(
  args.switches.has('keep-board') ? { ...liveSource, prepareBoard: null } : liveSource,
  join(repoRoot, '.store', '.data.local', 'mission-control', 'runs'),
);
const [command = 'start', ...rest] = args.positional;

/**
 * Loads the rehearsed conversations `--preset <name>` names, which nothing on screen gives away. A
 * name that is wrong stops the command before the screen is taken.
 */
const presetNamed = (name: string | undefined): null | Preset => {
  try {
    return name === undefined ? null : loadPreset(name);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(2);
  }
};

if (args.switches.has('help') || command === 'help') {
  process.stdout.write(`${usage}\n`);
} else if (command === 'snapshot') {
  const first = rest.at(0);
  const isFile = first?.endsWith('.jsonl') === true;
  const name = (isFile ? 'flow' : (first ?? 'entry')) as ScreenName;
  if (!ScreenNames.includes(name)) {
    fail(`Unknown screen "${name}".`);
  }
  const panel = args.flags.get('panel');
  if (panel !== undefined && !PanelIds.includes(panel as PanelId)) {
    fail(`Unknown panel "${panel}". Panels: ${PanelIds.join(', ')}`);
  }
  const wanted = args.flags.get('profile');
  const profile =
    wanted === undefined ? profiles.active() : profiles.list().find(entry => entry.name === wanted);
  if (profile === undefined) {
    fail(
      `Unknown profile "${wanted}". Profiles: ${profiles
        .list()
        .map(entry => entry.name)
        .join(', ')}`,
    );
  }
  let grid: ReturnType<typeof renderScreen>;
  try {
    grid = renderScreen(name, {
      at: args.number('at'),
      cols: args.number('columns') ?? 150,
      file: (isFile ? first : rest.at(1)) ?? null,
      focus: args.flags.get('focus') ?? null,
      panel: panel as PanelId | undefined,
      profile: profile ?? BuiltInProfiles[0],
      rows: args.number('rows') ?? 42,
      seeded: args.switches.has('seeded'),
      tab: args.number('tab') ?? undefined,
      timeline: args.timeline,
    });
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  }
  const image = args.flags.get('png');
  if (image === undefined) {
    process.stdout.write(`${args.switches.has('ansi') ? grid.toAnsi() : grid.toPlain()}\n`);
  } else {
    writeFileSync(
      image,
      encodePng(new Rasterizer(grid.cols, grid.rows, 2640, 1600).frame(grid), 2640, 1600),
    );
  }
} else if (
  command === 'start' ||
  command === 'replay' ||
  command === 'engine' ||
  command === 'live'
) {
  const log = rest.at(0);
  const named =
    command === 'replay'
      ? scenarioFor(log ?? fail('replay needs a log file.'))
      : command === 'engine'
        ? engineScenario(
            log === 'autonomous' || log === 'manual'
              ? log
              : fail('engine takes autonomous or manual.'),
          )
        : null;
  const preset = presetNamed(args.flags.get('preset'));
  const liveFile = command === 'live' && log !== undefined ? log : defaultLiveFile;
  const screen = process.stdout.isTTY === true ? new Screen() : null;
  screen?.enter();
  /* The mouse reports are taken out of stdin before Ink reads it, and passed to the app through
     this hook. */
  const mouse: { handle: (event: MouseEvent) => void } = { handle: () => undefined };
  const stdin =
    screen !== null && process.stdin.isTTY === true
      ? mouseStdin(process.stdin, event => mouse.handle(event))
      : null;
  try {
    const instance = render(
      <App
        columns={args.number('columns')}
        control={control}
        direct={named}
        directLive={command === 'live'}
        liveAgents={liveAgents}
        liveFile={liveFile}
        mouse={stdin === null ? null : mouse}
        preset={preset}
        profiles={profiles}
        rows={args.number('rows')}
        screen={screen}
        timeline={args.timeline}
      />,
      screen === null
        ? { exitOnCtrlC: true }
        : {
            exitOnCtrlC: true,
            patchConsole: false,
            stdout: Screen.sink(),
            ...(stdin === null ? {} : { stdin }),
          },
    );
    await instance.waitUntilExit();
  } finally {
    screen?.leave();
    await liveAgents.close();
  }
} else {
  fail(`Unknown command "${command}".`);
}

import { resolve } from 'node:path';

import { exportRun, exportTitle } from '../src/export/export.ts';
import { replayWorld } from '../src/export/replay-world.ts';
import { parseKeys, parseSpeeds, parseTime } from '../src/export/timeline.ts';
import { BuiltInProfiles } from '../src/profiles.ts';

const Usage = `Films Mission Control to video frames, 30 a second.

  mission-control:export --profile <name> --out <dir> [options]
    --scenario single|team     the engine's scenario (the profile's, else team)
    --mode autonomous|manual   who submits the actions (autonomous)
    --seed <n>                 the engine's seed (the profile's, else 7)
    --speeds <timeline>        video time at each speed, as 0:20s@x20,0:14s@x60 (the last holds)
    --keys <cues>              keys pressed at video times, as 0:41s:tab,0:43s:x,0:44s:enter
    --pause-hold <time>        how long each pause point stays on screen (4s)
    --on-pause <command>       runs at each pause, blocking, with PAUSE_PR, PAUSE_REASON and
                               PAUSE_URL set
    --mirror, --no-mirror      whether the run writes to GitHub (the profile's, else off)
    --log <file.jsonl>         films a recording instead of the engine
    --until <time>             stops at this video time
    --size 1080|2160           the frame height (1080)
    --fps <n>                  frames a second (30)

  mission-control:export --title-card --out <dir> [--subtitle <text>] [--seconds 6]
    [--subtitle-at 1.5s]

With ffmpeg on the PATH it writes <dir>/run.mp4; otherwise <dir>/frames/%06d.png. A cue sheet
(cues.txt, cues.json) gives the video time of each pause, key, speed change and the first held
write.`;

const argv = process.argv.slice(2);
const value = (name: string): string | undefined => {
  const index = argv.indexOf(`--${name}`);
  return index < 0 ? undefined : argv[index + 1];
};
const flag = (name: string): boolean => argv.includes(`--${name}`);

const fail = (message: string): never => {
  process.stderr.write(`${message}\n\n${Usage}\n`);
  process.exit(1);
};

/**
 * Returns the scenario a `--scenario` names, and ends the export on one it cannot film, so no other
 * run is filmed in its place.
 */
const scenarioNamed = (name: string | undefined): 'single' | 'team' | undefined => {
  switch (name) {
    case 'single':
    case 'team':
    case undefined:
      return name;
    default:
      return fail(`--scenario ${name} cannot be filmed: single or team.`);
  }
};

const out = value('out') ?? fail('--out is required.');
const fps = Number(value('fps') ?? 30);
const height = value('size') === '2160' ? 2160 : 1080;
const width = height === 2160 ? 3840 : 1920;

if (flag('title-card')) {
  const file = await exportTitle({
    fps,
    height,
    out: resolve(out),
    seconds: parseTime(value('seconds') ?? '6'),
    subtitle: value('subtitle') ?? null,
    subtitleAt: parseTime(value('subtitle-at') ?? '1.5'),
    title: 'MOTLEY FOOL DEMO',
    width,
  });
  process.stdout.write(`wrote ${file}\n`);
} else {
  const name =
    value('profile') ?? fail('--profile is required, so the header says truthfully what is real.');
  const profile =
    BuiltInProfiles.find(entry => entry.name === name) ??
    fail(
      `No profile named ${name} in demo/profiles: ` +
        `${BuiltInProfiles.map(entry => entry.name).join(', ')}.`,
    );
  const log = value('log');
  const until = value('until');
  const started = Date.now();
  const { cues, output } = await exportRun({
    cols: 220,
    fps,
    height,
    keys: parseKeys(value('keys') ?? ''),
    make: log === undefined ? undefined : replayWorld(resolve(log)),
    mirror: flag('mirror') ? true : flag('no-mirror') ? false : undefined,
    mode: value('mode') === 'manual' ? 'manual' : 'autonomous',
    onPause: value('on-pause') ?? null,
    out: resolve(out),
    pauseHold: parseTime(value('pause-hold') ?? '4'),
    profile: { agents: profile.agents, ci: profile.ci, github: profile.github, name: profile.name },
    rows: 64,
    runProfile: profile,
    scenario: scenarioNamed(value('scenario')),
    seed: value('seed') === undefined ? undefined : Number(value('seed')),
    speeds: parseSpeeds(value('speeds') ?? '0s@x20'),
    until: until === undefined ? null : parseTime(until),
    width,
  });
  process.stdout.write(
    `wrote ${output} in ${Math.round((Date.now() - started) / 1000)}s; ` +
      `${cues.length} cues in ${resolve(out, 'cues.txt')}\n`,
  );
}

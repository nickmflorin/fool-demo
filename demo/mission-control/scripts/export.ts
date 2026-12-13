import { resolve } from 'node:path';

import type { Preset } from '../src/entry/presets.ts';
import type { Recording } from '../src/export/recording.ts';
import type { RunProfile } from '../src/profiles.ts';

import { loadPreset } from '../src/entry/presets.ts';
import { exportRun, exportTitle } from '../src/export/export.ts';
import { readRecording } from '../src/export/recording.ts';
import { parseKeys, parseSpeeds, parseSpotlights, parseTime } from '../src/export/timeline.ts';
import { BuiltInProfiles } from '../src/profiles.ts';

const Usage = `Films Mission Control to video frames, 30 a second.

  mission-control:export --profile <name> --out <dir> [options]
    --preset <name>            films two developers' conversations, each typing its prompt; --keys
                               adds keys to that: tab goes to the diagnostics, the agents and
                               back, and backtab goes the other way
    --type-at <times>          when each developer starts typing, as 2s,25s (one after the other)
    --answer-after <time>      how long a question waits in a conversation before a yes (3s)
    --scenario single|team     the engine's scenario (the profile's, else team)
    --mode autonomous|manual   who submits the actions (autonomous)
    --seed <n>                 the engine's seed (the profile's, else 7)
    --speeds <timeline>        video time at each speed, as 0:20s@x20,0:14s@x60 (the last holds;
                               x6 for a film that opens on conversations, else x20)
    --keys <cues>              keys pressed at video times, as 0:41s:tab,0:43s:x,0:44s:enter
    --spotlight <spans>        darkens all but the picked panel, as 0:41s-0:52s,1:10s-1:20s; ↑↓
                               picks one, and an opened panel is never darkened around
    --pause-hold <time>        how long each pause point stays on screen (4s)
    --on-pause <command>       runs at each pause, blocking, with PAUSE_PR, PAUSE_REASON and
                               PAUSE_URL set
    --mirror, --no-mirror      whether the run writes to GitHub (the profile's engine block,
                               else off)
    --log <file.jsonl>         films a recording instead of the engine, opening on its developers'
                               conversations where it has them; --speeds counts the log's own
                               seconds, each prompt types itself to end as the log has it sent (or
                               from --type-at, for each developer's first), and the header says
                               what the log does of its run; one that marks no pauses is held at
                               its first self-review, CI failure and merge
    --until <time>             films up to this video time, holding the last frame past the end
    --size 1080|2160           the frame height (1080)
    --fps <n>                  frames a second (30)

  mission-control:export --title-card --out <dir> [--subtitle <text>] [--seconds 6]
                         [--subtitle-at 1.5s]

With ffmpeg on the PATH it writes <dir>/run.mp4; otherwise <dir>/run-frames/%06d.png. A cue
sheet (cues.txt, cues.json) gives the video time of each pause, key, speed change, prompt, answer
and the first held write, and of each plan, first agent, refused commit, stop, review, CI result,
rebase and merge. Of a log, each cue also says where the log stood.`;

/**
 * Defines the terminal a film shows: its cells, 9 by 17 pixels at 1080p and 18 by 34 at 2160p, fill
 * a 16:9 frame to within a few pixels.
 */
const FilmColumns = 213;

const FilmRows = 63;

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
 * Reads an argument, and ends the export with the reason on one it cannot read.
 */
const read = <T>(parse: (text: string) => T, text: string): T => {
  try {
    return parse(text);
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
};

const presetNamed = (name: string): Preset => {
  const clash = ['log', 'mirror', 'mode', 'no-mirror', 'scenario', 'seed'].find(flag);
  if (clash !== undefined) {
    fail(`--preset sets the whole run, so it takes no --${clash}.`);
  }
  return read(loadPreset, name);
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
      return fail(
        `--scenario ${name} cannot be filmed: single or team, or a conversation with --preset.`,
      );
  }
};

const profileNamed = (name: string): RunProfile =>
  BuiltInProfiles.find(entry => entry.name === name) ??
  fail(
    `No profile named ${name} in demo/profiles: ` +
      `${BuiltInProfiles.map(entry => entry.name).join(', ')}.`,
  );

const recordingAt = (file: string): Recording =>
  readRecording(resolve(file), { live: profileNamed('live'), scripted: profileNamed('dev') });

const out = value('out') ?? fail('--out is required.');
const fps = Number(value('fps') ?? 30);
const height = value('size') === '2160' ? 2160 : 1080;
const width = height === 2160 ? 3840 : 1920;

if (flag('title-card')) {
  const file = await exportTitle({
    fps,
    height,
    out: resolve(out),
    seconds: read(parseTime, value('seconds') ?? '6'),
    subtitle: value('subtitle') ?? null,
    subtitleAt: read(parseTime, value('subtitle-at') ?? '1.5'),
    title: 'MOTLEY FOOL DEMO',
    width,
  });
  process.stdout.write(`wrote ${file}\n`);
} else {
  const log = value('log');
  const recording = log === undefined ? null : read(recordingAt, log);
  // A log may name a profile of its own, so the mode it is filmed in comes from who played it.
  const recordedMode = recording === null ? undefined : recording.isRealTime ? 'live' : 'dev';
  const name =
    value('profile') ??
    recordedMode ??
    fail('--profile is required, so the header says truthfully what is real.');
  if (recordedMode !== undefined && recordedMode !== name) {
    fail(`The log is of a ${recordedMode} run, so it cannot be filmed as ${name}.`);
  }
  const profile = profileNamed(name);
  const until = value('until');
  const started = Date.now();
  const presetName = value('preset');
  const hasConversations =
    presetName !== undefined || (recording !== null && recording.developers.length > 0);

  const { cues, output } = await exportRun({
    answerAfter: read(parseTime, value('answer-after') ?? '3'),
    cols: FilmColumns,
    fps,
    height,
    keys: read(parseKeys, value('keys') ?? ''),
    mirror: flag('mirror') ? true : flag('no-mirror') ? false : undefined,
    mode: value('mode') === 'manual' ? 'manual' : 'autonomous',
    onPause: value('on-pause') ?? null,
    out: resolve(out),
    pauseHold: read(parseTime, value('pause-hold') ?? '4'),
    preset: presetName === undefined ? null : presetNamed(presetName),
    profile: recording?.profile ?? {
      agents: profile.agents,
      ci: profile.ci,
      github: profile.github,
      name: profile.name,
    },
    recording,
    rows: FilmRows,
    runProfile: profile,
    scenario: scenarioNamed(value('scenario')),
    seed: value('seed') === undefined ? undefined : Number(value('seed')),
    speeds: read(parseSpeeds, value('speeds') ?? (hasConversations ? '0s@x6' : '0s@x20')),
    spotlights: read(parseSpotlights, value('spotlight') ?? ''),
    typeAt: (value('type-at') ?? '')
      .split(',')
      .filter(Boolean)
      .map(time => read(parseTime, time)),
    until: until === undefined ? null : read(parseTime, until),
    width,
  });
  process.stdout.write(
    `wrote ${output} in ${Math.round((Date.now() - started) / 1000)}s; ` +
      `${cues.length} cues in ${resolve(out, 'cues.txt')}\n`,
  );
}

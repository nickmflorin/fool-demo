import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConversationSession } from '../entry/session.ts';
import type { EngineHost } from '../host.ts';
import type { RunProfile } from '../profiles.ts';
import type { Beat } from './beats.ts';
import type { Recording } from './recording.ts';
import type { KeyCue, SpeedSpan, SpotlightSpan } from './timeline.ts';
import type { Preset } from '../entry/presets.ts';
import type { ProfileBadge } from '../render/context.ts';

import {
  drawEngine,
  engineRepo,
  engineRunClock,
  startProfileRun,
  stepEngine,
  syncing,
  withSpeed,
} from '../engine.ts';
import { createEnding, createPresenter } from '../entry/presenter.ts';
import {
  conversationKey,
  drawConversation,
  showTiles,
  startConversation,
  startReplay,
  tickConversation,
} from '../entry/session.ts';
import { promptSeconds } from '../entry/typing.ts';
import { engineKey, tickView } from '../host.ts';
import { NoKey } from '../keys.ts';
import { initialForm } from '../render/action.ts';
import { speedText } from '../render/chrome.ts';
import { initialDesk } from '../render/context.ts';

import { createBeats } from './beats.ts';
import { frameKey, openFilm } from './film.ts';
import { rasterize, Rasterizer } from './raster.ts';
import { replayWorld } from './replay-world.ts';
import { landing, NamedKeys, secondsUntil, speedAt, spotlightAt } from './timeline.ts';
import { createTypist } from './typist.ts';

export interface ExportOptions {
  /**
   * How long a question waits in a conversation before it is answered yes, in video seconds.
   */
  answerAfter: number;
  cols: number;
  fps: number;
  height: number;
  keys: readonly KeyCue[];
  /**
   * Whether the run writes to GitHub as it goes, where the command says; otherwise the profile
   * decides.
   */
  mirror?: boolean;
  mode: 'autonomous' | 'manual';
  /**
   * A command run at each pause point, blocking until it exits, with the pull request and reason in
   * its environment.
   */
  onPause: null | string;
  out: string;
  /**
   * How long a pause point holds on screen before the run resumes, in video seconds.
   */
  pauseHold: number;
  /**
   * The conversation to film, in place of a scenario.
   */
  preset: null | Preset;
  profile: ProfileBadge;
  /**
   * The recorded run to film in place of the engine's, or null.
   */
  recording: null | Recording;
  rows: number;
  /**
   * The profile the run plays under, whose engine block gives the defaults the command leaves out.
   */
  runProfile: Pick<RunProfile, 'agents' | 'engine' | 'name'>;
  scenario?: 'single' | 'team';
  seed?: number;
  speeds: readonly SpeedSpan[];
  /**
   * The stretches in which the screen darkens around the picked panel.
   */
  spotlights: readonly SpotlightSpan[];
  /**
   * The instant each developer of the preset starts typing, in the preset's order; the rest
   * follow on.
   */
  typeAt: readonly number[];
  /**
   * Where to stop, in video seconds; past the run's end, its last frame stays until then.
   */
  until: null | number;
  width: number;
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Defines one moment the cue sheet records, at its video time.
 */
interface Cue {
  at: number;
  detail: string;
  kind: 'answer' | 'end' | 'key' | 'pause' | 'speed' | 'type' | 'write-held' | Beat['kind'];
}

const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;

const pressKey = (
  host: EngineHost,
  session: ConversationSession | null,
  cue: KeyCue,
  size: { cols: number; rows: number },
): void => {
  const { input, key } = NamedKeys.get(cue.key) ?? { input: cue.key, key: NoKey };
  const move =
    session === null
      ? null
      : conversationKey(session, input, key, cue.at, Math.floor(size.rows / 2));
  switch (move) {
    case 'handled':
    case 'help':
    case 'menu':
      return;
    case null:
    case 'speed':
      switch (engineKey(host, input, key, size.cols, size.rows)) {
        case 'handled':
        case 'unhandled':
          return;
        case 'out':
          if (session !== null) {
            showTiles(session);
          }
      }
  }
};

/**
 * Defines the speed a film plays at where its timeline gives none.
 */
const DefaultSpeed = 20;

/**
 * Returns the speeds a recorded run is filmed at: the ones given, and, up to the first words of
 * each developer with a typing time, what has those words typed from that time.
 */
const replaySpeeds = (
  { developers, words }: Recording,
  { speeds, typeAt }: Pick<ExportOptions, 'speeds' | 'typeAt'>,
): readonly SpeedSpan[] =>
  landing(
    speeds.length === 0 ? [{ seconds: 0, speed: DefaultSpeed }] : speeds,
    developers
      .flatMap(({ id }, index) => {
        const first = words.find(({ login }) => login === id);
        const video = typeAt.at(index);
        return first === undefined || video === undefined
          ? []
          : [{ run: first.at, video: video + promptSeconds(first.text) }];
      })
      .toSorted((one, other) => one.run - other.run),
  );

/**
 * Opens what is filmed: a preset's conversations, a recorded run's, or no conversation where the
 * run has none.
 */
const openSession = (
  { preset, recording, runProfile }: ExportOptions,
  speeds: readonly SpeedSpan[],
): ConversationSession | null => {
  if (recording !== null) {
    return recording.developers.length === 0
      ? null
      : startReplay(
          runProfile,
          { isRealTime: recording.isRealTime, speed: speedAt(speeds, 0, DefaultSpeed) },
          replayWorld(recording),
        );
  }
  if (preset === null) {
    return null;
  }
  const session = startConversation(runProfile, preset);
  if (session === null) {
    throw new Error(`The ${runProfile.name} profile's agents are live, so no preset plays.`);
  }
  return session;
};

/**
 * Films an engine run to video frames at a fixed rate, moving it as the app's timer does, pressing
 * the cued keys, and holding each pause point for a set time after running the pause command.
 * Writes a cue sheet beside the frames.
 */
export const exportRun = async (
  options: ExportOptions,
): Promise<{ cues: Cue[]; output: string }> => {
  mkdirSync(options.out, { recursive: true });
  const raster = new Rasterizer(options.cols, options.rows, options.width, options.height);
  const sink = openFilm({ ...options, name: 'run' });
  const speeds =
    options.recording === null ? options.speeds : replaySpeeds(options.recording, options);
  const session = openSession(options, speeds);
  const host: EngineHost = session?.engine ?? {
    desk: initialDesk(),
    focused: false,
    form: initialForm(),
    formOpen: false,
    halt: null,
    paused: false,
    run: startProfileRun(
      options.runProfile,
      {
        mirror: options.mirror,
        mode: options.mode,
        scenario: options.scenario,
        seed: options.seed,
        speed: speedAt(speeds, 0, DefaultSpeed),
      },
      options.recording === null ? undefined : replayWorld(options.recording),
    ),
    seenPause: -1,
    selected: null,
  };
  const present =
    session === null || options.recording !== null ? null : createPresenter(session, options);
  const type =
    session === null || options.recording === null
      ? null
      : createTypist(session, options.recording.words, (now, at) =>
          secondsUntil(speeds, now, at - host.run.world.time, DefaultSpeed),
        );
  const isOver =
    session === null || options.recording !== null
      ? () => host.run.world.finished
      : createEnding(session);
  const cues: Cue[] = [];
  const stood: number[] = [];
  const dt = 1 / options.fps;
  let frame = 0;
  let keyIndex = 0;
  let holdUntil: null | number = null;
  let wroteHeld = false;
  const beats = createBeats();
  let told = 0;
  let speed = host.run.speed;
  let endedAt: null | number = null;
  for (;;) {
    const at = frame * dt;
    if (options.until !== null && at >= options.until) {
      break;
    }
    /* The last state stays on screen for three seconds, or up to the time the film was asked to run
       to. */
    if (endedAt === null && isOver()) {
      endedAt = at;
      cues.push({ at, detail: 'the run finished', kind: 'end' });
    }
    if (options.until === null && endedAt !== null && at >= endedAt + 3) {
      break;
    }
    cues.push(...(present?.(at) ?? []));
    for (
      let cue = options.keys.at(keyIndex);
      cue !== undefined && cue.at <= at;
      cue = options.keys.at(keyIndex)
    ) {
      keyIndex += 1;
      pressKey(host, session, { ...cue, at }, options);
      cues.push({ at, detail: cue.key, kind: 'key' });
    }
    const wanted = speedAt(speeds, at, host.run.speed);
    if (wanted !== speed) {
      speed = wanted;
      host.run = withSpeed(host.run, speed);
      cues.push({ at, detail: speedText(speed), kind: 'speed' });
    }
    /* A write to GitHub takes the time it takes: the video waits for it rather than filming the
       wait. */
    while (syncing(host.run)) {
      await sleep(50);
    }
    if (holdUntil !== null && at >= holdUntil) {
      holdUntil = null;
      host.halt = null;
      host.paused = false;
    }
    if (!host.paused && endedAt === null) {
      host.run = stepEngine(host.run, dt);
    }
    cues.push(...(type?.(at) ?? []));
    if (session !== null) {
      tickConversation(session, at);
    }
    const before = host.seenPause;
    tickView(host, host.run.state, host.run.clock);
    if (host.seenPause !== before && host.halt !== null) {
      const { pr, reason } = host.halt;
      cues.push({
        at,
        detail: pr === null || reason.includes(`#${pr}`) ? reason : `${reason} (#${pr})`,
        kind: 'pause',
      });
      holdUntil = at + options.pauseHold;
      if (options.onPause !== null) {
        const repo = engineRepo(host.run);
        // `env` adds these to the environment the command inherits.
        spawnSync(
          'env',
          [
            `PAUSE_PR=${pr ?? ''}`,
            `PAUSE_REASON=${reason}`,
            `PAUSE_URL=${pr === null || repo === null ? '' : `https://github.com/${repo}/pull/${pr}`}`,
            `PAUSE_VIDEO_TIME=${clock(at)}`,
            'sh',
            '-c',
            options.onPause,
          ],
          { stdio: 'inherit' },
        );
      }
    }
    const fresh = host.run.entries.slice(told).map(({ event }) => event);
    told = host.run.entries.length;
    cues.push(...beats(fresh, host.run.state).map(beat => ({ ...beat, at })));
    if (!wroteHeld) {
      const held = Object.values(host.run.state.tree.nodes).find(node =>
        node.name.startsWith('write held'),
      );
      if (held !== undefined) {
        wroteHeld = true;
        cues.push({ at, detail: held.name, kind: 'write-held' });
      }
    }
    const grid =
      session !== null && !session.entry.isPanelView
        ? drawConversation(session, {
            cols: options.cols,
            now: at,
            profile: options.profile,
            rows: options.rows,
          })
        : drawEngine(host.run, {
            cols: options.cols,
            desk: host.desk,
            focused: host.focused,
            form: host.formOpen ? host.form : null,
            halt: host.halt,
            paused: host.paused,
            profile: options.profile,
            rows: options.rows,
            selected: host.selected,
          });
    const pixels = raster.frame(grid);
    const strength = grid.picked === null ? 0 : spotlightAt(options.spotlights, at);
    if (grid.picked !== null && strength > 0) {
      // Why the film stopped is read at the foot of the screen, so that line keeps its light.
      raster.spotlight(
        pixels,
        host.halt === null
          ? [grid.picked]
          : [grid.picked, { h: 1, w: grid.cols, x: 0, y: grid.rows - 1 }],
        strength,
      );
    }
    await sink.write(pixels, `${frameKey(grid)}:${strength}:${JSON.stringify(grid.picked)}`);
    // Where the run stood is what a timeline of speeds is written from.
    stood.push(...cues.slice(stood.length).map(() => engineRunClock(host.run)));
    frame += 1;
    // Let the engine's own work, such as a GitHub write, run between frames.
    await new Promise(resolve => setImmediate(resolve));
  }
  // A cue the run never reached is named, so a key meant for the film is not lost without a word.
  for (const cue of options.keys.slice(keyIndex)) {
    cues.push({ at: cue.at, detail: `${cue.key} not pressed: the film ended first`, kind: 'key' });
    stood.push(engineRunClock(host.run));
    process.stderr.write(
      `key ${cue.key} at ${clock(cue.at)} was not pressed: the film ended first\n`,
    );
  }
  const output = await sink.close();
  const sheet = cues
    .map((cue, index) =>
      [
        clock(cue.at),
        cue.kind.padEnd(14),
        cue.detail,
        ...(options.recording === null ? [] : [`[log ${clock(stood.at(index) ?? 0)}]`]),
      ].join('  '),
    )
    .join('\n');
  writeFileSync(join(options.out, 'cues.txt'), `${sheet}\n`);
  writeFileSync(
    join(options.out, 'cues.json'),
    `${JSON.stringify(
      options.recording === null
        ? cues
        : cues.map((cue, index) => ({ ...cue, log: stood.at(index) })),
      null,
      2,
    )}\n`,
  );
  return { cues, output };
};

export interface TitleOptions {
  fps: number;
  height: number;
  out: string;
  seconds: number;
  subtitle: null | string;
  /**
   * When the subtitle starts to fade in, in seconds from the card's start.
   */
  subtitleAt: number;
  title: string;
  width: number;
}

/**
 * Films the title card: the title in plain white on black, and the subtitle fading in under it.
 */
export const exportTitle = async (options: TitleOptions): Promise<string> => {
  mkdirSync(options.out, { recursive: true });
  const { height, width } = options;
  const titleH = Math.round(height * 0.16);
  const subtitleH = Math.round(height * 0.08);
  const title = rasterize(
    {
      bold: true,
      font: 'Menlo',
      h: titleH,
      mode: 'block',
      size: height * 0.07,
      text: options.title,
      w: width,
    },
    width * titleH,
  );
  const subtitle =
    options.subtitle === null
      ? null
      : rasterize(
          {
            bold: false,
            font: 'Menlo',
            h: subtitleH,
            mode: 'block',
            size: height * 0.03,
            text: options.subtitle,
            w: width,
          },
          width * subtitleH,
        );
  const titleY = Math.round(height / 2 - titleH * 0.75);
  const subtitleY = titleY + titleH;
  const sink = openFilm({ ...options, name: 'run' });
  const total = Math.round(options.seconds * options.fps);
  for (let frame = 0; frame < total; frame += 1) {
    const at = frame / options.fps;
    const fade = Math.max(0, Math.min(1, at - options.subtitleAt));
    const pixels = Buffer.alloc(width * height * 3);

    const blit = (mask: Buffer, top: number, gray: number): void => {
      for (const [i, level] of mask.entries()) {
        const value = Math.round((level / 255) * gray);
        if (value > 0) {
          const at3 = ((top + Math.floor(i / width)) * width + (i % width)) * 3;
          pixels[at3] = value;
          pixels[at3 + 1] = value;
          pixels[at3 + 2] = value;
        }
      }
    };

    blit(title, titleY, 255);
    if (subtitle !== null && fade > 0) {
      blit(subtitle, subtitleY, Math.round(215 * fade));
    }
    await sink.write(pixels, `title-${Math.round(fade * 255)}`);
  }
  return sink.close();
};

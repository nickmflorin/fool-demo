import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { linkSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { World, WorldOptions } from '../../../sim/index.mts';
import type { EngineHost } from '../host.ts';
import type { RunProfile } from '../profiles.ts';
import type { ProfileBadge } from '../render/context.ts';
import type { Grid } from '../render/grid.ts';
import type { KeyCue, SpeedSpan } from './timeline.ts';
import type { Key } from 'ink';
import type { Writable } from 'node:stream';

import { drawEngine, engineRepo, startProfileRun, stepEngine, syncing, withSpeed } from '../engine.ts';
import { engineKey, tickView } from '../host.ts';
import { initialForm } from '../render/action.ts';
import { initialDesk } from '../render/context.ts';
import { encodePng } from './png.ts';
import { rasterize, Rasterizer } from './raster.ts';
import { NamedKeys, speedAt } from './timeline.ts';

export interface ExportOptions {
  cols: number;
  fps: number;
  height: number;
  keys: readonly KeyCue[];
  /**
   * The world to film: the engine's, or a recording played through the engine's interface.
   */
  make?: (options: WorldOptions) => World;
  /**
   * Whether the run writes to GitHub as it goes, where the command says; otherwise the profile decides.
   */
  mirror?: boolean;
  mode: 'autonomous' | 'manual';
  /**
   * A command run at each pause point, blocking until it exits, with the pull request and reason in its environment.
   */
  onPause: null | string;
  out: string;
  /**
   * How long a pause point holds on screen before the run resumes, in video seconds.
   */
  pauseHold: number;
  profile: ProfileBadge;
  rows: number;
  /**
   * The profile the run plays under, whose engine block gives the defaults the command leaves out.
   */
  runProfile: Pick<RunProfile, 'engine' | 'name'>;
  scenario?: 'single' | 'team';
  seed?: number;
  speeds: readonly SpeedSpan[];
  /**
   * Where to stop, in video seconds, if before the run's end.
   */
  until: null | number;
  width: number;
}

/**
 * Where frames go: piped to ffmpeg as raw video when it is installed, else written as a numbered PNG sequence in which a
 * repeated frame is a hard link to the first copy.
 */
interface FrameSink {
  close(): Promise<string>;
  write(rgb: Buffer, key: string): Promise<void>;
}

const hasFfmpeg = (): boolean => spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

const ffmpegSink = (options: ExportOptions): FrameSink => {
  const file = join(options.out, 'run.mp4');
  const child = spawn(
    'ffmpeg',
    [
      ...['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24'],
      ...['-s', `${options.width}x${options.height}`, '-r', String(options.fps), '-i', '-'],
      ...['-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', file],
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const input = child.stdin as Writable;
  const done = new Promise<void>((resolve, reject) => {
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
  });
  return {
    close: async () => {
      input.end();
      await done;
      return file;
    },
    write: rgb =>
      new Promise(resolve => {
        if (input.write(rgb)) {
          resolve();
        } else {
          input.once('drain', () => resolve());
        }
      }),
  };
};

const pngSink = (options: ExportOptions): FrameSink => {
  const dir = join(options.out, 'frames');
  mkdirSync(dir, { recursive: true });
  const written = new Map<string, string>();
  let index = 0;
  return {
    close: async () => join(dir, '%06d.png'),
    write: async (rgb, key) => {
      const file = join(dir, `${String(index).padStart(6, '0')}.png`);
      index += 1;
      const first = written.get(key);
      if (first === undefined) {
        writeFileSync(file, encodePng(rgb, options.width, options.height));
        written.set(key, file);
      } else {
        linkSync(first, file);
      }
    },
  };
};

/**
 * A frame's identity: the same text in the same styles draws the same pixels.
 */
const frameKey = (grid: Grid): string => createHash('sha1').update(JSON.stringify(grid.toLines())).digest('hex');

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/**
 * One moment the cue sheet records, at its video time.
 */
interface Cue {
  at: number;
  detail: string;
  kind: 'end' | 'key' | 'pause' | 'speed' | 'write-held';
}

const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;

/**
 * Films an engine run to video frames at a fixed rate, moving it as the app's timer does, pressing the cued keys, and
 * holding each pause point for a set time after running the pause command. Writes a cue sheet beside the frames.
 */
export const exportRun = async (options: ExportOptions): Promise<{ cues: Cue[]; output: string }> => {
  mkdirSync(options.out, { recursive: true });
  const raster = new Rasterizer(options.cols, options.rows, options.width, options.height);
  const sink = hasFfmpeg() ? ffmpegSink(options) : pngSink(options);
  const host: EngineHost = {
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
        speed: speedAt(options.speeds, 0, 20),
      },
      options.make,
    ),
    seenPause: -1,
    selected: null,
  };
  const cues: Cue[] = [];
  const dt = 1 / options.fps;
  let frame = 0;
  let keyIndex = 0;
  let holdUntil: null | number = null;
  let wroteHeld = false;
  let speed = host.run.speed;
  let endedAt: null | number = null;
  for (;;) {
    const at = frame * dt;
    if (options.until !== null && at >= options.until) {
      break;
    }
    // A run ends three seconds after its world finishes, so the last state is on screen long enough to read.
    if (endedAt === null && host.run.world.finished) {
      endedAt = at;
      cues.push({ at, detail: 'the run finished', kind: 'end' });
    }
    if (endedAt !== null && at >= endedAt + 3) {
      break;
    }
    while (keyIndex < options.keys.length && options.keys[keyIndex]!.at <= at) {
      const cue = options.keys[keyIndex]!;
      keyIndex += 1;
      const named = NamedKeys[cue.key];
      engineKey(host, named?.input ?? cue.key, (named?.key ?? {}) as unknown as Key, options.cols, options.rows);
      cues.push({ at, detail: cue.key, kind: 'key' });
    }
    const wanted = speedAt(options.speeds, at, host.run.speed);
    if (wanted !== speed) {
      speed = wanted;
      host.run = withSpeed(host.run, speed);
      cues.push({ at, detail: `×${speed}`, kind: 'speed' });
    }
    // A write to GitHub takes the time it takes: the video waits for it rather than filming the wait.
    while (syncing(host.run)) {
      await sleep(50);
    }
    if (holdUntil !== null && at >= holdUntil) {
      holdUntil = null;
      host.halt = null;
      host.paused = false;
    }
    if (!host.paused) {
      host.run = stepEngine(host.run, dt);
    }
    const before = host.seenPause;
    tickView(host, host.run.state, host.run.clock);
    if (host.seenPause !== before && host.halt !== null) {
      const { pr, reason } = host.halt;
      cues.push({ at, detail: pr === null || reason.includes(`#${pr}`) ? reason : `${reason} (#${pr})`, kind: 'pause' });
      holdUntil = at + options.pauseHold;
      if (options.onPause !== null) {
        const repo = engineRepo(host.run);
        const pr = host.halt.pr;
        spawnSync(options.onPause, {
          env: {
            ...process.env,
            PAUSE_PR: pr === null ? '' : String(pr),
            PAUSE_REASON: host.halt.reason,
            PAUSE_URL: pr === null || repo === null ? '' : `https://github.com/${repo}/pull/${pr}`,
            PAUSE_VIDEO_TIME: clock(at),
          },
          shell: true,
          stdio: 'inherit',
        });
      }
    }
    if (!wroteHeld) {
      const held = Object.values(host.run.state.tree.nodes).find(node => node.name.startsWith('write held'));
      if (held !== undefined) {
        wroteHeld = true;
        cues.push({ at, detail: held.name, kind: 'write-held' });
      }
    }
    const grid = drawEngine(host.run, {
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
    await sink.write(raster.frame(grid), frameKey(grid));
    frame += 1;
    // Let the engine's own work, such as a GitHub write, run between frames.
    await new Promise(resolve => setImmediate(resolve));
  }
  // A cue the run never reached is named, so a key meant for the film is not lost without a word.
  for (const cue of options.keys.slice(keyIndex)) {
    cues.push({ at: cue.at, detail: `${cue.key} not pressed: the film ended first`, kind: 'key' });
    process.stderr.write(`key ${cue.key} at ${clock(cue.at)} was not pressed: the film ended first\n`);
  }
  const output = await sink.close();
  const sheet = cues.map(cue => `${clock(cue.at)}  ${cue.kind.padEnd(10)}  ${cue.detail}`).join('\n');
  writeFileSync(join(options.out, 'cues.txt'), `${sheet}\n`);
  writeFileSync(join(options.out, 'cues.json'), `${JSON.stringify(cues, null, 2)}\n`);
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
    { bold: true, font: 'Menlo', h: titleH, mode: 'block', size: height * 0.07, text: options.title, w: width },
    width * titleH,
  );
  const subtitle =
    options.subtitle === null
      ? null
      : rasterize(
          { bold: false, font: 'Menlo', h: subtitleH, mode: 'block', size: height * 0.03, text: options.subtitle, w: width },
          width * subtitleH,
        );
  const titleY = Math.round(height / 2 - titleH * 0.75);
  const subtitleY = titleY + titleH;
  const sink = hasFfmpeg()
    ? ffmpegSink({ fps: options.fps, height, out: options.out, width } as ExportOptions)
    : pngSink({ fps: options.fps, height, out: options.out, width } as ExportOptions);
  const total = Math.round(options.seconds * options.fps);
  for (let frame = 0; frame < total; frame += 1) {
    const at = frame / options.fps;
    const fade = Math.max(0, Math.min(1, at - options.subtitleAt));
    const pixels = Buffer.alloc(width * height * 3);
    const blit = (mask: Buffer, top: number, gray: number): void => {
      for (let i = 0; i < mask.length; i += 1) {
        const value = Math.round((mask[i]! / 255) * gray);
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

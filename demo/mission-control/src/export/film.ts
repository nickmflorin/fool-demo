import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { linkSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Grid } from '../render/grid.ts';

import { encodePng } from './png.ts';

export interface FilmOptions {
  fps: number;
  height: number;
  /**
   * The film's file name, without its extension.
   */
  name: string;
  /**
   * The folder the film is written to.
   */
  out: string;
  width: number;
}

/**
 * Defines where frames go, one after another, until the film is closed.
 */
export interface Film {
  /**
   * Finishes the film and returns the path it was written to.
   */
  close(): Promise<string>;
  /**
   * Adds a frame of packed RGB rows. Frames with the same key hold the same pixels.
   */
  write(rgb: Buffer, key: string): Promise<void>;
}

const hasFfmpeg = (): boolean =>
  spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;

const videoFilm = ({ fps, height, name, out, width }: FilmOptions): Film => {
  const file = join(out, `${name}.mp4`);
  const child = spawn(
    'ffmpeg',
    [
      ...['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24'],
      ...['-s', `${width}x${height}`, '-r', String(fps), '-i', '-'],
      // cspell:disable-next-line
      ...['-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', file],
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = new Promise<void>((resolve, reject) => {
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
  });
  return {
    close: async () => {
      child.stdin.end();
      await done;
      return file;
    },
    write: rgb =>
      new Promise(resolve => {
        if (child.stdin.write(rgb)) {
          resolve();
        } else {
          child.stdin.once('drain', () => resolve());
        }
      }),
  };
};

const imageFilm = ({ height, name, out, width }: FilmOptions): Film => {
  const dir = join(out, `${name}-frames`);
  mkdirSync(dir, { recursive: true });
  const written = new Map<string, string>();
  let index = 0;
  return {
    close: () => Promise.resolve(join(dir, '%06d.png')),
    write: (rgb, key) => {
      const file = join(dir, `${String(index).padStart(6, '0')}.png`);
      index += 1;
      const first = written.get(key);
      if (first === undefined) {
        writeFileSync(file, encodePng(rgb, width, height));
        written.set(key, file);
      } else {
        linkSync(first, file);
      }
      return Promise.resolve();
    },
  };
};

/**
 * Opens a film to write frames to: an h264 video where ffmpeg is installed, else a numbered PNG
 * sequence in which a repeated frame is a hard link to its first copy.
 */
export const openFilm = (options: FilmOptions): Film => {
  mkdirSync(options.out, { recursive: true });
  return hasFfmpeg() ? videoFilm(options) : imageFilm(options);
};

/**
 * Names a frame by what it draws: the same text in the same styles draws the same pixels.
 */
export const frameKey = (grid: Grid): string =>
  createHash('sha1').update(JSON.stringify(grid.toLines())).digest('hex');

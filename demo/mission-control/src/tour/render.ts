import type { TourScene } from './plan.ts';
import type { TourSource } from './source.ts';

import { frameKey, openFilm } from '../export/film.ts';
import { Rasterizer } from '../export/raster.ts';

import { drawTour, TourColumns, TourRows } from './draw.ts';
import { tourTree } from './tree.ts';
import { changesOf, viewAt } from './view.ts';

export const TourFrame = { fps: 30, height: 1080, width: 1920 } as const;

/**
 * Defines how long a change takes to fade in, in seconds.
 */
const FadeSeconds = 0.2;

/**
 * Defines how long a scene's last state stays after its narration, in seconds.
 */
const TailSeconds = 1;

/**
 * Defines how many drawn frames are kept: the two a fade blends, and a few a scroll passes.
 */
const KeptFrames = 4;

interface Frame {
  key: string;
  rgb: Buffer;
}

const blend = (from: Buffer, to: Buffer, share: number): Buffer => {
  const out = Buffer.allocUnsafe(to.length);
  for (let at = 0; at < to.length; at += 1) {
    const before = from[at] ?? 0;
    out[at] = before + ((to[at] ?? 0) - before) * share;
  }
  return out;
};

/**
 * Creates the painter of a repository's scenes: it returns the frame a scene shows at an instant,
 * part way through a fade just after a change.
 */
export const createPainter = (
  source: TourSource,
): ((scene: TourScene, seconds: number) => Frame) => {
  const tree = tourTree(source.files);
  const raster = new Rasterizer(TourColumns, TourRows, TourFrame.width, TourFrame.height);
  const kept = new Map<string, Frame>();

  const still = (scene: TourScene, seconds: number): Frame => {
    const grid = drawTour(scene.title, viewAt(scene, seconds), tree, source);
    const key = frameKey(grid);
    const frame = kept.get(key) ?? { key, rgb: raster.frame(grid) };
    kept.delete(key);
    kept.set(key, frame);
    for (const old of [...kept.keys()].slice(0, -KeptFrames)) {
      kept.delete(old);
    }
    return frame;
  };
  return (scene, seconds) => {
    const frame = still(scene, seconds);
    const change = changesOf(scene).findLast(at => at <= seconds);
    const share = change === undefined ? 1 : (seconds - change) / FadeSeconds;
    if (change === undefined || share >= 1) {
      return frame;
    }
    const before = still(scene, change - 1 / (2 * TourFrame.fps));
    return {
      key: `${before.key}-${frame.key}-${share}`,
      rgb: blend(before.rgb, frame.rgb, share),
    };
  };
};

/**
 * Films one scene with no sound, to the frame nearest its narration's length and a second more, and
 * returns the path it was written to.
 */
export const filmScene = async (
  scene: TourScene,
  paint: ReturnType<typeof createPainter>,
  out: string,
): Promise<string> => {
  const film = openFilm({ ...TourFrame, name: `scene-${scene.id}`, out });
  const frames = Math.round((scene.seconds + TailSeconds) * TourFrame.fps);
  for (let index = 0; index < frames; index += 1) {
    const { key, rgb } = paint(scene, index / TourFrame.fps);
    await film.write(rgb, key);
  }
  return film.close();
};

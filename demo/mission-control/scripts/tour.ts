import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import type { TourPlan, TourScene } from '../src/tour/plan.ts';

import { encodePng } from '../src/export/png.ts';
import { FilePanelRows } from '../src/tour/draw.ts';
import { loadPlan } from '../src/tour/plan.ts';
import { problemsOf } from '../src/tour/problems.ts';
import { createPainter, filmScene, TourFrame } from '../src/tour/render.ts';
import { openSource } from '../src/tour/source.ts';

const Usage = `Films the code tour from the repository's own files, as a silent 1080p video a scene.

  tour:export --plan <tour.json> --out <dir> [--scenes 4,5]
  tour:export --plan <tour.json> --frame <scene>:<seconds> --png <file>

Only tracked files are shown, as they are on disk. Each scene is written to <dir>/scene-<id>.mp4,
its narration's length and a second more, or to a PNG sequence where ffmpeg is not installed.`;

const sceneOf = (plan: TourPlan, id: string): TourScene => {
  const scene = plan.scenes.find(entry => entry.id === id);
  if (scene === undefined) {
    throw new Error(
      `The plan has no scene ${id}. Scenes: ${plan.scenes.map(entry => entry.id).join(', ')}.`,
    );
  }
  return scene;
};

const run = async (): Promise<void> => {
  const {
    values: { frame, out, plan: planFile, png, scenes },
  } = parseArgs({
    options: {
      frame: { type: 'string' },
      out: { type: 'string' },
      plan: { type: 'string' },
      png: { type: 'string' },
      scenes: { type: 'string' },
    },
  });
  if (planFile === undefined || (frame === undefined ? out : png) === undefined) {
    throw new Error(Usage);
  }
  const plan = loadPlan(resolve(planFile));
  const source = openSource(plan.repository);
  const problems = problemsOf(plan, source, FilePanelRows);
  if (problems.length > 0) {
    throw new Error(`The plan cannot be filmed:\n  ${problems.join('\n  ')}`);
  }
  const paint = createPainter(source);
  if (frame !== undefined && png !== undefined) {
    const [, id = '', seconds = ''] = /^([\w-]+):(\d+(?:\.\d+)?)$/.exec(frame) ?? [];
    if (id === '') {
      throw new Error(`--frame takes a scene and its seconds, as 5:12.5, not ${frame}.`);
    }
    const { rgb } = paint(sceneOf(plan, id), Number(seconds));
    writeFileSync(resolve(png), encodePng(rgb, TourFrame.width, TourFrame.height));
    process.stdout.write(`wrote ${resolve(png)}\n`);
    return;
  }
  for (const scene of scenes?.split(',').map(id => sceneOf(plan, id)) ?? plan.scenes) {
    process.stdout.write(`wrote ${await filmScene(scene, paint, resolve(out ?? '.'))}\n`);
  }
};

try {
  await run();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}

import { readFileSync } from 'node:fs';

import { z } from 'zod';

const LineNumber = z.number().int().positive();

const TreeCue = z.strictObject({
  /**
   * The folders to open; none leaves the tree at its root, collapsed.
   */
  expand: z.array(z.string().min(1)).default([]),
  /**
   * The entries marked one after another, each staying marked.
   */
  highlight: z.array(z.string().min(1)).default([]),
  /**
   * Whether the opened folders' lists scroll by until the next cue.
   */
  scroll: z.boolean().default(false),
  /**
   * The seconds between one mark and the next.
   */
  stagger: z.number().nonnegative().default(0),
});

const OpenCue = z.strictObject({
  file: z.string().min(1),
  /**
   * The line ranges marked, both ends included.
   */
  highlight: z.array(z.tuple([LineNumber, LineNumber])).default([]),
  /**
   * The only lines to show of a long file.
   */
  outline: z.array(LineNumber).min(1).optional(),
  /**
   * The first line shown.
   */
  top: LineNumber.default(1),
});

const Cue = z.strictObject({
  /**
   * The seconds into the scene at which the cue takes effect.
   */
  at: z.number().nonnegative(),
  cue: z.string(),
  open: OpenCue.optional(),
  tree: TreeCue.optional(),
});

const Scene = z.strictObject({
  /**
   * The narration the scene plays under, which the film leaves out.
   */
  audio: z.string(),
  cues: z.array(Cue),
  id: z.string().regex(/^[\w-]+$/),
  seconds: z.number().positive(),
  title: z.string().min(1),
});

const TourPlanSchema = z.strictObject({
  repository: z.string().min(1),
  scenes: z.array(Scene).min(1),
});

/**
 * Defines what each scene of the code tour shows, and when.
 */
export type TourPlan = z.infer<typeof TourPlanSchema>;

export type TourScene = z.infer<typeof Scene>;

export type OpenFile = z.infer<typeof OpenCue>;

/**
 * Reads a plan's text, or throws with what is wrong with its shape.
 */
export const parsePlan = (text: string): TourPlan => {
  const parsed = TourPlanSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    const problems = parsed.error.issues.map(({ message, path }) =>
      [...(path.length === 0 ? [] : [path.join('.')]), message].join(': '),
    );
    throw new Error(`This is not a tour plan: ${problems.join('; ')}`);
  }
  return parsed.data;
};

export const loadPlan = (file: string): TourPlan => parsePlan(readFileSync(file, 'utf8'));

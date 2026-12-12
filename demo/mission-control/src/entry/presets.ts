import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

const Numbers = z.array(z.number().int().positive()).min(1);

const Action = z.discriminatedUnion('kind', [
  z.strictObject({
    issues: Numbers,
    kind: z.literal('work-on-issues'),
    options: z
      .strictObject({
        addressFeedback: z.boolean(),
        draft: z.boolean(),
        fixCi: z.boolean(),
        mergeWhenReady: z.boolean(),
        planFirst: z.boolean(),
        selfReview: z.boolean(),
        stack: z.boolean(),
      })
      .partial()
      .optional(),
  }),
  z.strictObject({ author: z.string().min(1), kind: z.literal('review-when-opened') }),
  z.strictObject({
    kind: z.enum(['address-feedback', 'fix-ci', 'merge', 'rebase', 'review-pr']),
    pr: z.number().int().positive(),
  }),
]);

const Turn = z.strictObject({
  actions: z.array(Action),
  /**
   * The seconds a film waits before typing this prompt, from the moment the one before was sent.
   */
  delay: z.number().nonnegative().optional(),
  prompt: z.string().min(1),
});

const PresetSchema = z.strictObject({
  developers: z
    .array(z.strictObject({ name: z.enum(['Nick', 'Teammate']), turns: z.array(Turn) }))
    .length(2),
  mode: z.enum(['dev', 'live']),
  name: z.string().min(1),
  seed: z.number().int(),
});

/**
 * Defines what each developer says in a rehearsed run, and what each prompt sets off.
 */
export type Preset = z.infer<typeof PresetSchema>;

export type PresetTurn = z.infer<typeof Turn>;

export const PresetsDirectory = fileURLToPath(new URL('../../../presets/', import.meta.url));

/**
 * Reads a preset by name, or throws with what is wrong with it.
 */
export const loadPreset = (name: string, directory: string = PresetsDirectory): Preset => {
  const file = join(directory, `${name}.json`);
  if (!existsSync(file)) {
    const known = existsSync(directory)
      ? readdirSync(directory)
          .filter(entry => entry.endsWith('.json'))
          .map(entry => entry.slice(0, -'.json'.length))
      : [];
    throw new Error(
      `No preset named "${name}" in ${directory}. Presets: ${known.join(', ') || 'none'}.`,
    );
  }
  const parsed = PresetSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      ({ message, path }) => `${path.join('.')}: ${message}`,
    );
    throw new Error(`${file} is not a preset: ${problems.join('; ')}`);
  }
  return parsed.data;
};

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

import type { PromptNames, SeededIssue } from '../../../scenario/seeded-issues.mts';

import { withIssueNumbers } from '../../../scenario/seeded-issues.mts';

const Turn = z.strictObject({
  /**
   * The seconds before this prompt types itself: in a film, from the moment the one before was
   * sent; on a reply, from the turn it waits for.
   */
  delay: z.number().nonnegative().optional(),
  /**
   * The words typed, where `{{<issue key>}}` stands for the number the board gave that issue, and
   * `{{presenter}}` and `{{teammate}}` for the two developers.
   */
  prompt: z.string().min(1),
  /**
   * Set on a reply, which waits until Claude has ended its turn, then types itself.
   */
  when: z.literal('your move').optional(),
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
 * Defines what each developer says in a rehearsed run.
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

/**
 * Writes each prompt of a preset with the numbers a board gave its issues and the developers'
 * names, or throws on an issue the board does not have.
 */
export const fillPrompts = (
  preset: Preset,
  issues: readonly Pick<SeededIssue, 'key' | 'number'>[],
  names: PromptNames,
): Preset => ({
  ...preset,
  developers: preset.developers.map(developer => ({
    ...developer,
    turns: developer.turns.map(turn => {
      const { data, error } = withIssueNumbers(turn.prompt, issues, names);
      if (error !== undefined) {
        throw new Error(`Preset ${preset.name}, ${developer.name}: ${error.message}`);
      }
      return { ...turn, prompt: data };
    }),
  })),
});

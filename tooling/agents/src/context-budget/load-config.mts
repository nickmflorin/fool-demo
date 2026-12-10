import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import yaml from 'js-yaml';
import { z } from 'zod';
import type { MeasurementKey } from '@tooling/monorepo/config/context-budget';
import { BoundableFields, ConfigKeys } from '@tooling/monorepo/config/context-budget';

import { parse } from './parse.mts';

/**
 * Defines the name of the hand-authored policy file, which sits at the repository root.
 */
export const ConfigFileName = 'context-budget.config.yaml';

/**
 * Defines a limit as the policy file spells it, already optional.
 *
 * Optionality is baked in here rather than applied per key, so the shape handed to
 * {@link Object.fromEntries} is one named type and the resulting object keeps its value type
 * instead of widening to `any`.
 */
const OptionalLimitSchema = z.object({ limit: z.number().int().positive() }).strict().optional();

/**
 * Defines one bounded measurement.
 *
 * A limit is reported when a measurement passes it and never fails a run, because the budget is a
 * report.
 */
export interface Limit {
  readonly limit: number;
}

/**
 * Defines the policy the checker reads, with nothing left to resolve.
 *
 * The `limits` record is partial by design: a measurement with no entry is tracked and never
 * enforced, which is the budget's default posture rather than a gap.
 */
export interface Config {
  /**
   * Whether the budget does anything at all.
   *
   * False only where the policy says so outright, which is the blanket switch: nothing is measured,
   * nothing is recorded, and no caller of the budget reports anything.
   */
  readonly isEnabled: boolean;
  readonly limits: Partial<Record<MeasurementKey, Limit>>;
}

/**
 * Defines the policy file's shape, and resolves it into the form the checker reads.
 *
 * The key `enabled` defaults to true, so the switch only ever needs writing to turn the budget off.
 * It is the one key that stops the run before anything is measured or written, which is what makes
 * it a way out if the measurement itself ever becomes the problem.
 *
 * Every limit is optional, and so is the `limits` block itself. A measurement nothing bounds is
 * measured and recorded, and a bounded one is reported when it passes its limit; neither fails a
 * run.
 *
 * The measurements it may bound are spelled out as explicit keys and the object is `strict`, which
 * is what keeps optionality from becoming silence: a misspelled `per-file-types` is a read error
 * rather than a limit that reads as deliberately absent and never fires again.
 */
const ConfigSchema = z
  .object({
    enabled: z.boolean().default(true),
    limits: z
      .object(
        Object.fromEntries(
          BoundableFields.map((field): [string, typeof OptionalLimitSchema] => [
            ConfigKeys[field],
            OptionalLimitSchema,
          ]),
        ),
      )
      .strict()
      .default({}),
  })
  .strict()
  .transform(
    (config): Config => ({
      isEnabled: config.enabled,
      limits: Object.fromEntries(
        Object.entries(config.limits).flatMap(([key, bound]): [string, Limit][] => {
          /* istanbul ignore next -- zod leaves an absent optional key out of its output rather than
             setting it to undefined, so this arm only narrows the Partial the type declares. */
          if (bound === undefined) {
            return [];
          }
          return [[key, { limit: bound.limit }]];
        }),
      ),
    }),
  );

/**
 * Reads the policy file.
 *
 * @throws {Error} If the file is absent or does not satisfy the schema.
 */
export const readConfig = (repoRoot: string): Config => {
  const path = join(repoRoot, ConfigFileName);
  if (!existsSync(path)) {
    throw new Error(
      `${ConfigFileName} is missing from ${repoRoot}, so the budget has no policy to read. ` +
        'Restore it rather than writing the policy into the report.',
    );
  }
  return parse(ConfigSchema, ConfigFileName, yaml.load(readFileSync(path, 'utf8')) ?? {});
};

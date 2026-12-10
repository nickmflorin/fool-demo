import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import yaml from 'js-yaml';
import { z } from 'zod';
import {
  BoundableFields,
  ConfigKeys,
  PerTurnFloorKey,
} from '@tooling/monorepo/config/context-budget';

import { parse } from '../parse.mts';

/**
 * Defines the name of the machine-written ledger, which sits beside the policy file.
 */
export const LedgerFileName = 'context-budget.ledger.yaml';

const CountSchema = z.number().int().nonnegative();

/**
 * Defines what one file type's entry records.
 *
 * The entry is optional so that {@link z.record} infers `Partial`: a ledger is keyed by whatever
 * paths the run that wrote it found, so any lookup into it can miss, and a record whose values are
 * declared always present makes every one of those lookups read as safe. YAML has no way to spell
 * `undefined`, so nothing this permits can be written.
 */
const LedgerTypeSchema = z
  .object({ rules: CountSchema, 'scoped-tokens': CountSchema, 'turn-tokens': CountSchema })
  .strict()
  .optional();

/**
 * Defines the ledger's shape, so a hand-mangled or half-merged file is rejected rather than
 * compared against.
 */
const LedgerSchema = z
  .object({
    measurements: z
      .object(Object.fromEntries(BoundableFields.map(field => [ConfigKeys[field], CountSchema])))
      .strict(),
    [PerTurnFloorKey]: CountSchema,
    types: z.record(z.string(), LedgerTypeSchema),
  })
  .strict();

/**
 * Describes the figures a committed ledger carries.
 */
export type Ledger = z.infer<typeof LedgerSchema>;

export const ledgerPath = (repoRoot: string): string => join(repoRoot, LedgerFileName);

/**
 * Reads the committed ledger verbatim, or null when there is none to read.
 *
 * The text rather than the parsed value is what the drift check compares, so a ledger that parses
 * to the same figures but was reformatted by hand is still reported and rewritten.
 */
export const readLedgerText = (repoRoot: string): null | string => {
  const path = ledgerPath(repoRoot);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
};

/**
 * Validates a committed ledger, so the deltas reported against it are computed from real figures.
 *
 * @throws {Error} If the contents do not satisfy the schema.
 */
export const parseLedger = (contents: string): Ledger =>
  parse(LedgerSchema, LedgerFileName, yaml.load(contents));

export const renderLedger = (ledger: Ledger): string => yaml.dump(ledger, { lineWidth: -1 });

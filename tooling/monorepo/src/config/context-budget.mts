/**
 * Defines every figure a run produces, named as the code refers to it.
 *
 * The record is a `const` object with its type derived from it rather than an `enum`, because
 * Node's type stripping runs these files, erases annotations and refuses any construct that emits
 * runtime code: an `enum` fails outright with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`. The name carries
 * the value and the type alike, so every call site reads as it would against an enum.
 */
export const MeasurementField = {
  AlwaysOn: 'alwaysOn',
  PerFileType: 'perFileType',
  PlanStart: 'planStart',
  PlanStartWithSignals: 'planStartWithSignals',
  PlanTier: 'planTier',
  Scoped: 'scoped',
  Total: 'total',
  Universal: 'universal',
} as const;

/**
 * Defines one figure a run produces.
 */
export type MeasurementField = (typeof MeasurementField)[keyof typeof MeasurementField];

/**
 * Defines the fields with a list of rule files behind them, which is what a measurement's entries
 * are keyed by.
 *
 * {@link MeasurementField.PerFileType} and {@link MeasurementField.Total} are absent because
 * neither is a tier: the first is the heaviest entry in the per-type table and the second is a sum
 * across two tiers, so neither has a set of rules that is its own. The plan figures are absent for
 * the same reason.
 */
export const TierFields = [
  MeasurementField.AlwaysOn,
  MeasurementField.Scoped,
  MeasurementField.Universal,
] as const satisfies readonly MeasurementField[];

/**
 * Defines a field that a rule file belongs to.
 */
export type TierField = (typeof TierFields)[number];

/**
 * Defines the fields a policy may bound.
 *
 * {@link MeasurementField.Scoped} is absent deliberately, because the field sums every scoped rule
 * in the corpus, a figure no single turn pays: a turn on a `.tsx` file never loads the markdown,
 * manifest or Python rules the sum counts. What bounds a real turn is
 * {@link MeasurementField.PerFileType}.
 */
export const BoundableFields = [
  MeasurementField.AlwaysOn,
  MeasurementField.PerFileType,
  MeasurementField.PlanStart,
  MeasurementField.PlanStartWithSignals,
  MeasurementField.PlanTier,
  MeasurementField.Total,
  MeasurementField.Universal,
] as const satisfies readonly MeasurementField[];

/**
 * Defines a field a limit may be set against.
 */
export type BoundableField = (typeof BoundableFields)[number];

/**
 * Defines the name each bounded measurement carries in the policy file and the ledger.
 *
 * The hyphenated spelling is those two files', and it is also what the checker prints on a breach,
 * so the name in the terminal is the name to go and edit. The spelling stops here: every walk that
 * needs both spellings starts from {@link BoundableFields} and reads the key off this record, so
 * nothing ever has to map a hyphenated name back to a field.
 */
export const ConfigKeys = {
  [MeasurementField.AlwaysOn]: 'always-on',
  [MeasurementField.PerFileType]: 'per-file-type',
  [MeasurementField.PlanStart]: 'plan-start',
  [MeasurementField.PlanStartWithSignals]: 'plan-start-with-signals',
  [MeasurementField.PlanTier]: 'plan-tier',
  [MeasurementField.Total]: 'total',
  [MeasurementField.Universal]: 'universal',
} as const satisfies Record<BoundableField, string>;

/**
 * Defines the measurement names, as the policy and the ledger both spell them.
 */
export type MeasurementKey = (typeof ConfigKeys)[BoundableField];

/**
 * Defines the ledger key holding what every turn pays before it reads a file: the always-on tier
 * plus the universal one.
 *
 * The figure is recorded rather than left to be derived from the always-on and universal
 * measurements, because it is rounded once over their summed bytes and adding the two rounded
 * figures can miss it by a token. Every file type's cost is built on this number, so a reader doing
 * the arithmetic has to be given the one the checker actually used.
 *
 * The key sits at the ledger's root rather than under `measurements`, which is why it is a key of
 * its own rather than a member of {@link MeasurementField}.
 */
export const PerTurnFloorKey = 'per-turn-floor';

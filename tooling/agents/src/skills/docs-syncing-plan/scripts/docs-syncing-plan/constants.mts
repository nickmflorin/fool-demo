import type { SyncingPlansRunSetting } from './types.mts';

/**
 * Defines the modes the docs-syncing-plan command runs in.
 */
export const SyncingPlansMode = Object.freeze({
  Audit: 'audit',
  Left: 'left',
  Report: 'report',
  Sync: 'sync',
} as const);

export type SyncingPlansMode = (typeof SyncingPlansMode)[keyof typeof SyncingPlansMode];

/**
 * Defines the modes that work inside a run directory, and so require `--run`.
 */
export const SyncingPlansRunModes = [
  SyncingPlansMode.Report,
  SyncingPlansMode.Sync,
] as const satisfies readonly SyncingPlansMode[];

/**
 * Defines a mode that works inside a run directory.
 */
export type SyncingPlansRunMode = (typeof SyncingPlansRunModes)[number];

/**
 * Defines the ref a plan and the code are judged at where `--base` is not given.
 *
 * Work counts as landed only once it has reached `main`.
 */
export const SyncingPlansDefaultBase = 'origin/main';

/**
 * Defines the name of the file in a run directory that records the run.
 */
export const RunRecordFile = 'run.json';

/**
 * Defines the name of the file in a run directory that the `report` mode writes.
 */
export const RunReportFile = 'report.md';

/**
 * Defines the clause that ends each next step the `report` mode prints, sending the reader back to
 * the same run directory once the agents it names have written their verdicts.
 */
export const RerunReportClause = 'then run report again with the same --run.';

/**
 * Defines the command-line flag that gives each run setting.
 */
export const SyncingPlansRunSettingFlags = {
  base: '--base',
  pageFilters: '--page',
  tickedScope: '--ticked',
} as const satisfies Record<SyncingPlansRunSetting, string>;

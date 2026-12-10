import type { Result } from '@tooling/lib/errors';

import type {
  DeprecatedLocalConfigFindingKind,
  DroppedSettingReason,
  LocalSettingsReadingState,
} from './constants.mts';
import type { DeprecatedWorkflowsBlock } from './deprecated-workflows-block.mts';
import type { ConversionRefusedError } from './errors.mts';

/**
 * Defines a local settings object read as plain data: a settings file's default export, or an
 * object nested in one.
 */
export type LocalSettings = Readonly<Record<string, unknown>>;

/**
 * Defines the text of settings printed as a literal, or the refusal where a value cannot be
 * written as one.
 */
export type PrintedLiteral = Result<string, ConversionRefusedError>;

/**
 * Defines where in the settings a merge runs, and the file its additions were read from.
 */
export interface SettingsMergeOptions {
  /**
   * The dotted path of the object being merged, empty at the root.
   */
  readonly keyPath: string;
  /**
   * The path of the file the additions were read from.
   */
  readonly source: string;
}

/**
 * Defines the deprecated `workflows` settings, sorted by the key of the new form each converts to.
 */
export interface WorkflowsSettings {
  /**
   * The settings bound for `afterPush` in the local pull request workflow settings.
   */
  readonly afterPush: LocalSettings;
  /**
   * The settings the new form has no place for.
   */
  readonly dropped: readonly DroppedSetting[];
  /**
   * The settings bound for `verification` in the local checks settings.
   */
  readonly verification: LocalSettings;
}

/**
 * Defines the type a converted settings file's default export satisfies, and the import that
 * brings it in.
 */
export interface GeneratedFileHeader {
  readonly importLine: string;
  readonly typeName: string;
}

/**
 * Defines the header and the destination of a converted settings file.
 */
export interface GeneratedSettingsFileOptions {
  readonly header: GeneratedFileHeader;
  readonly path: string;
}

/**
 * Defines where in a converted settings file a value is printed.
 */
export interface LiteralPrintContext {
  /**
   * The number of literals that enclose the value.
   */
  readonly depth: number;
  /**
   * The dotted path of the value from the file's root.
   */
  readonly keyPath: string;
  readonly path: string;
}

/**
 * Defines one member of an object or array literal in a converted settings file.
 */
export interface LiteralMember {
  /**
   * The dotted path of the value from the file's root.
   */
  readonly keyPath: string;
  /**
   * The key and colon written before the value, empty for an array item.
   */
  readonly prefix: string;
  readonly value: unknown;
}

export interface LiteralBrackets {
  readonly close: string;
  readonly open: string;
}

/**
 * Defines a local settings file that loaded as plain settings.
 */
export interface LoadedLocalSettingsReading {
  readonly path: string;
  readonly reason?: never;
  readonly settings: LocalSettings;
  readonly state: typeof LocalSettingsReadingState.Loaded;
  /**
   * The file's original text, comments included.
   */
  readonly text: string;
}

/**
 * Defines a local settings file that exists and could not be loaded as plain settings.
 */
export interface UnloadableLocalSettingsReading {
  readonly path: string;
  /**
   * The message of the load's failure, or why its default export is not plain settings.
   */
  readonly reason: string;
  readonly settings?: never;
  readonly state: typeof LocalSettingsReadingState.Unloadable;
  readonly text?: never;
}

/**
 * Defines a local settings file that does not exist.
 */
export interface AbsentLocalSettingsReading {
  readonly path: string;
  readonly reason?: never;
  readonly settings?: never;
  readonly state: typeof LocalSettingsReadingState.Absent;
  readonly text?: never;
}

/**
 * Defines what a read of one local settings file found.
 */
export type LocalSettingsReading =
  | AbsentLocalSettingsReading
  | LoadedLocalSettingsReading
  | UnloadableLocalSettingsReading;

/**
 * Defines a settings file's default export and its text, before the export is checked.
 */
export interface LoadedSettingsFile {
  readonly settings: unknown;
  readonly text: string;
}

/**
 * Defines a local checks settings file that carries the deprecated `workflows` key, with those
 * settings sorted by where they convert to.
 */
export interface DeprecatedWorkflows {
  readonly reading: LoadedLocalSettingsReading;
  readonly settings: DeprecatedWorkflowsBlock;
}

/**
 * Defines settings the conversion adds to a settings file, and the file they were read from.
 */
export interface SettingsAddition {
  readonly additions: LocalSettings;
  /**
   * The path of the file the additions were read from.
   */
  readonly source: string;
}

/**
 * Defines what a read found in each local settings file the conversion concerns.
 */
export interface DeprecatedLocalConfigState {
  /**
   * The reading of the local checks settings file.
   */
  readonly checks: LocalSettingsReading;
  /**
   * The reading of the local pull request workflow settings file.
   */
  readonly prWorkflow: LocalSettingsReading;
  /**
   * The reading of the deprecated local review settings file.
   */
  readonly review: LocalSettingsReading;
}

/**
 * Defines what a read of the main checkout's local settings needs.
 */
export interface DeprecatedLocalConfigReadOptions {
  /**
   * The environment, whose variables can point the checks and pull request workflow settings files
   * away from the main checkout.
   */
  readonly env: Readonly<Record<string, string | undefined>>;
  /**
   * The root of the main checkout, which holds the local settings files.
   */
  readonly mainCheckoutRoot: string;
}

/**
 * Defines where a deprecated setting belongs in the new form.
 */
export interface SettingDestination {
  readonly file: string;
  /**
   * The key of the file that the setting goes under.
   */
  readonly key: string;
}

/**
 * Defines a local settings file in a deprecated form, and where its settings belong in the new
 * form.
 */
export interface DeprecatedFormFinding {
  readonly destinations: readonly SettingDestination[];
  readonly kind:
    | typeof DeprecatedLocalConfigFindingKind.ChecksWorkflows
    | typeof DeprecatedLocalConfigFindingKind.ReviewFile;
  readonly path: string;
  readonly reason?: never;
}

/**
 * Defines a local settings file that could not be loaded, which refuses the conversion until it
 * loads.
 */
export interface UnloadableLocalConfigFinding {
  readonly destinations?: never;
  readonly kind: typeof DeprecatedLocalConfigFindingKind.Unloadable;
  readonly path: string;
  readonly reason: string;
}

/**
 * Defines one finding a read of the main checkout's local settings reports.
 */
export type DeprecatedLocalConfigFinding = DeprecatedFormFinding | UnloadableLocalConfigFinding;

/**
 * Defines a setting the conversion drops rather than carrying it to the new form.
 */
export interface DroppedSetting {
  /**
   * The dotted path of the setting.
   */
  readonly keyPath: string;
  readonly reason: DroppedSettingReason;
  /**
   * The path of the file the setting was read from.
   */
  readonly source: string;
  readonly value: unknown;
}

/**
 * Defines the outcome of merging added settings into existing ones.
 */
export interface SettingsMerge {
  /**
   * The added settings that the existing settings already set, which are not carried.
   */
  readonly dropped: readonly DroppedSetting[];
  readonly merged: LocalSettings;
}

/**
 * Defines a file the conversion writes.
 */
export interface PlannedWrite {
  /**
   * The file's text before the write, or null where the file does not exist yet.
   */
  readonly original: null | string;
  readonly path: string;
  /**
   * The text the conversion writes.
   */
  readonly text: string;
}

/**
 * Defines a file the conversion deletes.
 */
export interface PlannedDelete {
  /**
   * The file's text before the delete.
   */
  readonly original: string;
  readonly path: string;
}

/**
 * Defines what one conversion changes and what it drops.
 */
export interface ConversionPlanState {
  readonly deletes: readonly PlannedDelete[];
  readonly dropped: readonly DroppedSetting[];
  readonly writes: readonly PlannedWrite[];
}

/**
 * Defines a file the conversion rewrote or deleted, with the text it held before.
 */
export interface RewrittenLocalConfig {
  readonly original: string;
  readonly path: string;
}

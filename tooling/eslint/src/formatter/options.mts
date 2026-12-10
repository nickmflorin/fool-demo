import { resolve } from 'node:path';

import { nonNegativeIntegerOf, positiveIntegerOf } from '@tooling/lib/integers';
import { readJsonFile } from '@tooling/lib/json-file';
import type { ChangedLinesDocument, DigestOptions } from '@tooling/monorepo/model';
import { ChangedLinesDocumentSchema } from '@tooling/monorepo/model';

import { LintDigestDefaults } from './defaults.mts';

/**
 * Defines the formatter's settings, each read from the environment variable
 * {@link SettingEnvironmentVariables} names for it.
 */
export const SettingVariable = Object.freeze({
  AreaDepth: 'area-depth',
  ChangedLines: 'changed-lines',
  ExpandAreas: 'expand-areas',
  ExpandRules: 'expand-rules',
  MarkdownFile: 'markdown-file',
  Threshold: 'threshold',
} as const);

export type SettingVariable = (typeof SettingVariable)[keyof typeof SettingVariable];

/**
 * Defines the environment variable that supplies each formatter setting.
 */
export const SettingEnvironmentVariables = Object.freeze({
  [SettingVariable.AreaDepth]: 'ESLINT_SUMMARY_AREA_DEPTH',
  [SettingVariable.ChangedLines]: 'ESLINT_CHANGED_LINES',
  [SettingVariable.ExpandAreas]: 'ESLINT_SUMMARY_EXPAND_AREAS',
  [SettingVariable.ExpandRules]: 'ESLINT_SUMMARY_EXPAND_RULES',
  [SettingVariable.MarkdownFile]: 'ESLINT_SUMMARY_MARKDOWN',
  [SettingVariable.Threshold]: 'ESLINT_SUMMARY_THRESHOLD',
} as const satisfies Record<SettingVariable, string>);

/**
 * Defines the threshold value under which every warning is listed and no rule is condensed.
 */
export const ListAllThreshold = 'none';

/**
 * Defines one setting's value as it was supplied, before it is checked.
 */
export interface RawSetting {
  /**
   * The flag or environment variable that supplied the value, which an error about it names.
   */
  readonly source: string;
  readonly value: string;
}

/**
 * Defines the formatter's settings as they were supplied, before they are checked.
 */
export interface RawSettings {
  /**
   * The supplied number of leading directories that name an area, or null to take the default.
   */
  readonly areaDepth: null | RawSetting;
  /**
   * The directory an area is measured from.
   */
  readonly areaRoot: string;
  /**
   * The path of the changed-lines document, or null where none is supplied.
   */
  readonly changedLines: null | string;
  /**
   * The prefixes of an area or a file path whose warnings stay listed when their rule is condensed.
   */
  readonly expandAreas: readonly string[];
  /**
   * The rules whose warnings are never condensed.
   */
  readonly expandRules: readonly string[];
  /**
   * The file the markdown summary is appended to, or null to write none.
   */
  readonly markdownFile: null | string;
  /**
   * The supplied number of warnings a rule may carry before it is condensed, or null to take the
   * default.
   */
  readonly threshold: null | RawSetting;
}

/**
 * Defines the formatter's settings once they are checked.
 */
export interface FormatterSettings {
  readonly digest: DigestOptions;
  /**
   * The absolute path the markdown summary is appended to, or null to write none.
   */
  readonly markdownFile: null | string;
  /**
   * The notice printed above the report where the changed-lines document could not be read, or
   * null where it was read or none was supplied.
   */
  readonly notice: null | string;
}

/**
 * Reads a supplied setting with its surrounding whitespace removed, or returns null where the value
 * is missing or blank.
 */
export const rawSettingOf = (source: string, value: string | undefined): null | RawSetting =>
  value === undefined || value.trim() === '' ? null : { source, value: value.trim() };

/**
 * Splits a comma-separated value into its entries, leaving out a blank one.
 */
export const listOf = (value: string | undefined): readonly string[] =>
  (value ?? '')
    .split(',')
    .map(entry => entry.trim())
    .filter(entry => entry !== '');

/**
 * Reads a supplied value with its surrounding whitespace removed, or returns null where it is
 * missing or blank.
 */
export const textOf = (value: string | undefined): null | string =>
  value === undefined || value.trim() === '' ? null : value.trim();

/**
 * Reads the formatter's settings from the environment variables
 * {@link SettingEnvironmentVariables} names.
 */
export const rawSettingsOfEnvironment = (
  environment: NodeJS.ProcessEnv,
  areaRoot: string,
): RawSettings => ({
  areaDepth: rawSettingOf(
    SettingEnvironmentVariables[SettingVariable.AreaDepth],
    environment[SettingEnvironmentVariables[SettingVariable.AreaDepth]],
  ),
  areaRoot,
  changedLines: textOf(environment[SettingEnvironmentVariables[SettingVariable.ChangedLines]]),
  expandAreas: listOf(environment[SettingEnvironmentVariables[SettingVariable.ExpandAreas]]),
  expandRules: listOf(environment[SettingEnvironmentVariables[SettingVariable.ExpandRules]]),
  markdownFile: textOf(environment[SettingEnvironmentVariables[SettingVariable.MarkdownFile]]),
  threshold: rawSettingOf(
    SettingEnvironmentVariables[SettingVariable.Threshold],
    environment[SettingEnvironmentVariables[SettingVariable.Threshold]],
  ),
});

const thresholdOf = (setting: null | RawSetting): null | number => {
  if (setting === null) {
    return LintDigestDefaults.threshold;
  }
  if (setting.value === ListAllThreshold) {
    return null;
  }
  const threshold = nonNegativeIntegerOf(setting.value);
  if (threshold === null) {
    throw new TypeError(
      `${setting.source} must be a non-negative integer or '${ListAllThreshold}', ` +
        `and it was '${setting.value}'.`,
    );
  }
  return threshold;
};

const areaDepthOf = (setting: null | RawSetting): number => {
  if (setting === null) {
    return LintDigestDefaults.areaDepth;
  }
  const areaDepth = positiveIntegerOf(setting.value);
  if (areaDepth === null) {
    throw new TypeError(
      `${setting.source} must be a positive integer, and it was '${setting.value}'.`,
    );
  }
  return areaDepth;
};

interface ChangedLinesRead {
  readonly document: ChangedLinesDocument | null;
  readonly notice: null | string;
}

const changedLinesOf = (path: null | string): ChangedLinesRead => {
  if (path === null) {
    return { document: null, notice: null };
  }
  const file = readJsonFile(path, { requireExistence: true, schema: ChangedLinesDocumentSchema });
  return file.error === undefined
    ? { document: file.data, notice: null }
    : {
        document: null,
        notice:
          `The changed-lines document could not be read (${file.error.message}), ` +
          'so warnings on changed lines are not told apart.',
      };
};

/**
 * Checks the supplied settings, resolves their paths against a working directory, and reads the
 * changed-lines document.
 *
 * @throws {TypeError}
 *   If the threshold is neither a non-negative integer nor {@link ListAllThreshold}, or the area
 *   depth is not a positive integer.
 */
export const settingsOf = (raw: RawSettings, cwd: string): FormatterSettings => {
  const changedLines = changedLinesOf(
    raw.changedLines === null ? null : resolve(cwd, raw.changedLines),
  );
  return {
    digest: {
      areaDepth: areaDepthOf(raw.areaDepth),
      areaRoot: raw.areaRoot,
      changedLines: changedLines.document,
      expandAreas: raw.expandAreas,
      expandRules: raw.expandRules,
      threshold: thresholdOf(raw.threshold),
    },
    markdownFile: raw.markdownFile === null ? null : resolve(cwd, raw.markdownFile),
    notice: changedLines.notice,
  };
};

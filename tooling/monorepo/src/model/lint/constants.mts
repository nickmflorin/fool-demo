/**
 * Defines the severities ESLint can configure a rule at.
 */
export const ConfiguredSeverity = Object.freeze({
  Error: 'error',
  Off: 'off',
  Warn: 'warn',
} as const);

/**
 * Defines the numeric severities ESLint writes on a message it reports.
 */
export const LintMessageLevel = Object.freeze({
  Error: 2,
  Warn: 1,
} as const);

/**
 * Defines the configured severity each numeric or named level in a rule's configuration entry
 * stands for.
 */
export const ConfiguredSeverityByLevel = {
  0: ConfiguredSeverity.Off,
  1: ConfiguredSeverity.Warn,
  2: ConfiguredSeverity.Error,
  error: ConfiguredSeverity.Error,
  off: ConfiguredSeverity.Off,
  warn: ConfiguredSeverity.Warn,
} as const satisfies Record<
  0 | 1 | 2 | 'error' | 'off' | 'warn',
  (typeof ConfiguredSeverity)[keyof typeof ConfiguredSeverity]
>;

/**
 * Defines the outcomes a workspace's census can end in, which a failed measurement is one of rather
 * than a count of zero findings.
 */
export const RuleCensusStatus = Object.freeze({
  Failed: 'failed',
  Measured: 'measured',
  Unconfigured: 'unconfigured',
} as const);

/**
 * Defines the headings of the columns of a census's text table, from the left.
 */
export const RuleCensusColumnTitles = [
  'workspace',
  'error',
  'warn',
  'total',
  'by messageId',
] as const;

/**
 * Defines the key under which findings that carry no `messageId` are counted.
 *
 * A plugin rule can report by `message` alone, and its findings still have to be counted.
 */
export const NoMessageIdBucket = '(no messageId)';

/**
 * Defines the most files whose configuration is read to find the severity a rule is configured at.
 */
export const RuleCensusSampleLimit = 200;

/**
 * Defines whether a rule configured at each severity reports at all.
 */
export const SeverityEnablesRule = {
  [ConfiguredSeverity.Error]: true,
  [ConfiguredSeverity.Off]: false,
  [ConfiguredSeverity.Warn]: true,
} as const satisfies Record<(typeof ConfiguredSeverity)[keyof typeof ConfiguredSeverity], boolean>;

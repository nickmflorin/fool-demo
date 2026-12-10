import { AfterPushPolicy } from '../../config/pr-workflow.mts';

/**
 * Defines the name of the deprecated local review settings file at the main checkout's root, whose
 * settings belong under `review` in the local pull request workflow settings.
 */
export const DeprecatedReviewConfigFile = 'review.config.local.mts';

/**
 * Defines the environment variable that points the checks at a local settings file other than the
 * main checkout's.
 */
export const ChecksLocalConfigEnvironmentVariable = 'CHECKS_LOCAL_CONFIG';

/**
 * Defines the command that converts the deprecated local settings to the current form.
 */
export const ConvertCommand = 'yarn workspace @tooling/agents deprecated-local-config:convert';

/**
 * Defines the flag that makes the conversion print its plan and change nothing.
 */
export const DryRunFlag = '--dry-run';

/**
 * Defines the deprecated key of the local checks settings that holds the workflow settings.
 */
export const WorkflowsKey = 'workflows';

/**
 * Defines the key of the local pull request workflow settings that takes the deprecated review
 * file's settings.
 */
export const ReviewKey = 'review';

/**
 * Defines the key of the local pull request workflow settings that takes the deprecated `ciWatch`
 * and `feedback` settings.
 */
export const AfterPushKey = 'afterPush';

/**
 * Defines the key of the local checks settings that takes the deprecated `fanOut` and
 * `localVerification` settings.
 */
export const VerificationKey = 'verification';

/**
 * Defines the keys of the deprecated `workflows` settings that the conversion carries to the new
 * form.
 */
export const DeprecatedWorkflowsKey = Object.freeze({
  CiWatch: 'ciWatch',
  FanOut: 'fanOut',
  Feedback: 'feedback',
  LocalVerification: 'localVerification',
} as const);

/**
 * Defines the values the deprecated `ciWatch` setting takes.
 */
export const CiWatch = Object.freeze({ Off: 'off', Watch: 'watch' } as const);

export type CiWatch = (typeof CiWatch)[keyof typeof CiWatch];

export const CiWatchValues = Object.values(CiWatch);

/**
 * Defines the `afterPush.ci` policy each value of the deprecated `ciWatch` setting converts to.
 */
export const CiWatchPolicies = {
  [CiWatch.Off]: AfterPushPolicy.Never,
  [CiWatch.Watch]: AfterPushPolicy.Auto,
} as const satisfies Record<CiWatch, AfterPushPolicy>;

/**
 * Defines the kinds of finding a read of the main checkout's local settings reports.
 */
export const DeprecatedLocalConfigFindingKind = Object.freeze({
  ChecksWorkflows: 'checks-workflows',
  ReviewFile: 'review-file',
  Unloadable: 'unloadable',
} as const);

export type DeprecatedLocalConfigFindingKind =
  (typeof DeprecatedLocalConfigFindingKind)[keyof typeof DeprecatedLocalConfigFindingKind];

/**
 * Defines the states a read of one local settings file can find it in.
 */
export const LocalSettingsReadingState = Object.freeze({
  Absent: 'absent',
  Loaded: 'loaded',
  Unloadable: 'unloadable',
} as const);

export type LocalSettingsReadingState =
  (typeof LocalSettingsReadingState)[keyof typeof LocalSettingsReadingState];

/**
 * Defines the reasons the conversion drops a setting rather than carrying it to the new form.
 */
export const DroppedSettingReason = Object.freeze({
  Overridden: 'overridden',
  Unmapped: 'unmapped',
} as const);

export type DroppedSettingReason = (typeof DroppedSettingReason)[keyof typeof DroppedSettingReason];

/**
 * Defines the clause the conversion's plan and report give for each reason a setting is dropped.
 */
export const DroppedSettingReasonTexts = {
  [DroppedSettingReason.Overridden]: 'the new-form file already sets it',
  [DroppedSettingReason.Unmapped]: 'the new form has no place for it',
} as const satisfies Record<DroppedSettingReason, string>;

/**
 * Defines the reasons the conversion refuses to run.
 */
export const ConversionRefusal = Object.freeze({
  Unloadable: 'unloadable',
  Unprintable: 'unprintable',
} as const);

export type ConversionRefusal = (typeof ConversionRefusal)[keyof typeof ConversionRefusal];

/**
 * Defines the changes the conversion makes to a local settings file.
 */
export const LocalConfigOperation = Object.freeze({ Delete: 'delete', Write: 'write' } as const);

export type LocalConfigOperation = (typeof LocalConfigOperation)[keyof typeof LocalConfigOperation];

/**
 * Defines the import and the type a converted local checks settings file is written with.
 */
export const GeneratedChecksHeader = {
  importLine:
    "import type { CheckOverrides } from '@tooling/agents/public-surface-types/check-schedule';",
  typeName: 'CheckOverrides',
} as const;

/**
 * Defines the import and the type a converted local pull request workflow settings file is written
 * with.
 */
export const GeneratedPrWorkflowHeader = {
  importLine:
    "import type { PrWorkflowOverrides } from '@tooling/agents/public-surface-types/pr-workflow';",
  typeName: 'PrWorkflowOverrides',
} as const;

/**
 * Defines the line that closes the conversion's plan and report, telling the developer the comments
 * in the old files are not carried over.
 */
export const DroppedCommentsLine =
  'Comments in the old files are not carried over; the original text of every file the ' +
  'conversion rewrites or deletes is printed, so nothing is lost.';

/**
 * Defines the keys a converted settings file writes without quotes.
 */
export const IdentifierKeyPattern = /^[A-Za-z_$][\w$]*$/;

/**
 * Defines the reason a settings file that loads but cannot be read as settings is reported as
 * unloadable.
 */
export const NotAnObjectReason = 'its default export is not a plain object';

/**
 * Defines one level of indentation in a converted settings file.
 */
export const LiteralIndent = '  ';

/**
 * Defines the part of a conversion plan for a settings file the conversion leaves unchanged.
 */
export const EmptyConversionPlanState = { deletes: [], dropped: [], writes: [] } as const;

export const ObjectLiteralBrackets = { close: '}', open: '{' } as const;

export const ArrayLiteralBrackets = { close: ']', open: '[' } as const;

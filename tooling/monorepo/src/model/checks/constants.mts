export const CommittedConfigFile = 'checks.config.mts';

/**
 * Defines the per-machine settings file's path, relative to the root of the main checkout.
 */
export const LocalConfigFile = 'checks.config.local.mts';

/**
 * Defines where each setting the retired `workflows` key held now goes, keyed by its old name.
 */
export const RetiredWorkflowSettings = {
  ciWatch: 'afterPush.ci in pr-workflow.config.local.mts (watch becomes auto, off becomes never)',
  fanOut: 'verification.fanOut in checks.config.local.mts',
  feedback: 'afterPush.feedback in pr-workflow.config.local.mts',
  localVerification: 'verification.localVerification in checks.config.local.mts',
} as const;

/**
 * Defines the destination reported for a retired setting that has no place in the current settings.
 */
export const UnplacedRetiredSetting = 'nowhere, so delete it';

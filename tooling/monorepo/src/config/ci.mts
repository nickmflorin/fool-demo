/**
 * Defines the identity a check script is named by in the CI lists: its workspace's name, a `#`, and
 * the script's name.
 */
export type CiCheckKey = `${string}#${string}`;

/**
 * Defines the command CI runs a check's checker under, where it is not the check's own script, by
 * the check's key.
 */
export const EquivalentCiCommands: ReadonlyMap<CiCheckKey, string> = new Map([
  ['@larder/api-contract#generated:check', 'yarn workspace @larder/api-contract enums:check'],
  ['larder-monorepo#contract:check', 'yarn workspace @larder/api-contract enums:check'],
  ['larder-monorepo#spelling:check', 'cspell lint .'],
]);

/**
 * Defines the checks no workflow runs today, held back until each is registered, by key.
 */
export const PendingCiChecks: ReadonlySet<CiCheckKey> = new Set([]);

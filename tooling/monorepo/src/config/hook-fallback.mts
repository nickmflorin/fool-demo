/**
 * Defines the path segments, from the checkout's root, of the folder that caches the hook source
 * extracted from a commit.
 */
export const HookFallbackCacheFolder = ['.cache', 'hook-fallback'] as const;

/**
 * Defines the repository paths extracted from a commit as the hook source.
 */
export const HookSourcePaths = ['tooling', 'packages/node-library'] as const;

/**
 * Defines the number of milliseconds a hook's run from the last commit is given before it is
 * ended.
 */
export const HookFallbackTimeoutMs = 50_000;

/**
 * Defines the number of milliseconds since its last use past which the cached hook source of
 * another commit can be pruned.
 */
export const HookSourceRetentionMs = 3_600_000;

/**
 * Defines the exit status reserved for a run from the last commit in which the hook failed too.
 */
export const HookFallbackFailedStatus = 86;

/**
 * Defines the file descriptor a run from the last commit writes its {@link HookFallbackSignal}
 * lines to.
 */
export const HookFallbackChannel = 3;

/**
 * Defines the lines a run from the last commit writes to {@link HookFallbackChannel} to report how
 * far it got.
 */
export const HookFallbackSignal = Object.freeze({
  Answered: 'answered',
  Loaded: 'loaded',
} as const);

/**
 * Defines the names of the environment variables that mark a process as a run from the last commit
 * and tell it where the checkout and the extracted source are.
 */
export const HookFallbackVariable = Object.freeze({
  Active: 'HOOK_RUNNER_FALLBACK',
  Root: 'HOOK_RUNNER_FALLBACK_ROOT',
  Snapshot: 'HOOK_RUNNER_FALLBACK_SNAPSHOT',
} as const);

/**
 * Defines the `code` values of the Node errors that mark a hook's failure as a defect in its code.
 *
 * Half-edited code produces these errors.
 */
export const HookDefectCodes = [
  'ERR_MODULE_NOT_FOUND',
  'ERR_PACKAGE_PATH_NOT_EXPORTED',
  'ERR_INVALID_TYPESCRIPT_SYNTAX',
  'ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX',
] as const;

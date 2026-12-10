/**
 * Defines the executable that stops and removes a background session.
 */
export const BackgroundSessionExecutable = 'claude';

/**
 * Defines the `claude` subcommands that close a background session.
 */
export const BackgroundSessionCommand = Object.freeze({
  Remove: 'rm',
  Stop: 'stop',
} as const);

export type BackgroundSessionCommand =
  (typeof BackgroundSessionCommand)[keyof typeof BackgroundSessionCommand];

/**
 * Defines the ways closing a background session can fail.
 */
export const BackgroundSessionCloseFailure = Object.freeze({
  NotFound: 'not-found',
  RemoveFailed: 'remove-failed',
  StopFailed: 'stop-failed',
  UnpushedCommits: 'unpushed-commits',
} as const);

export type BackgroundSessionCloseFailure =
  (typeof BackgroundSessionCloseFailure)[keyof typeof BackgroundSessionCloseFailure];

/**
 * Defines the pattern that marks the output of `claude rm` as a refusal over unpushed commits.
 *
 * The refusal names the `--discard-unpushed` flag, as the help text of `claude rm` states.
 */
export const UnpushedCommitsRefusalPattern = /--discard-unpushed/u;

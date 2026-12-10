/**
 * Configures how the hook dispatcher reads its command line and merges its hooks' answers.
 *
 * The dispatcher runs in a worktree before any install exists, so this file imports nothing.
 */

/**
 * Defines the character that joins a hook's identifier to each of its arguments in one word of the
 * hook dispatcher's command line.
 */
export const HookArgumentSeparator = ':';

/**
 * Defines the separator between the texts of several hooks' answers where one merged answer
 * carries them all.
 */
export const HookAnswerJoiner = '\n\n';

/**
 * Defines the exit status of a hook that refuses the call.
 *
 * Claude Code treats exit 2 as blocking and discards the hook's stdout, so a refusal outranks every
 * answer another hook gives.
 */
export const HookRefusedStatus = 2;

/**
 * Defines the exit status that reports a hook whose run threw and that nothing answered for.
 */
export const HookCrashedStatus = 1;

/**
 * Defines the rank of each permission decision a `PreToolUse` hook can give, where the higher rank
 * wins when several hooks answer one call.
 */
export const HookPermissionRanks = Object.freeze({
  allow: 0,
  ask: 1,
  deny: 2,
} as const);

/**
 * Defines the permission decisions a `PreToolUse` hook can give.
 */
export type HookPermissionDecision = keyof typeof HookPermissionRanks;

/**
 * Defines the subcommands of the `pr-attention` command: reporting the steps a pull request calls
 * for, closing an obligation with a reason, and releasing the pull request.
 */
export const AttentionSubcommand = Object.freeze({
  Check: 'check',
  Defer: 'defer',
  Release: 'release',
} as const);

export type AttentionSubcommand = (typeof AttentionSubcommand)[keyof typeof AttentionSubcommand];

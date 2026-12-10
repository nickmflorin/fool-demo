/**
 * Defines how a pull request's diff, read now, stands against the round a ledger stored for it.
 */
export const StoredRoundDiffKind = Object.freeze({
  /**
   * A diff whose patch ids differ from the stored round's.
   */
  Changed: 'changed',
  /**
   * A diff whose patch ids match the stored round's at a head other than the one it reviewed.
   */
  Rebased: 'rebased',
  /**
   * A diff whose patch ids match the stored round's at the head it reviewed, or one with no stored
   * round to compare against.
   */
  Unmoved: 'unmoved',
} as const);

export type StoredRoundDiffKind = (typeof StoredRoundDiffKind)[keyof typeof StoredRoundDiffKind];

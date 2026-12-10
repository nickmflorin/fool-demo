/**
 * Defines the decisions the rebase-scope script prints for a scope verdict.
 */
export const RebaseScopeDecision = Object.freeze({
  Skip: 'skip',
  Verify: 'verify',
} as const);

export type RebaseScopeDecision = (typeof RebaseScopeDecision)[keyof typeof RebaseScopeDecision];

/**
 * Defines the flags the rebase-scope script accepts, as `parseArgs` takes them.
 */
export const RebaseScopeOptions = {
  'conflicts-resolved': { type: 'boolean' },
  head: { type: 'string' },
  json: { type: 'boolean' },
  'new-base': { type: 'string' },
  'old-base': { type: 'string' },
  'pull-request-base': { type: 'string' },
} as const;

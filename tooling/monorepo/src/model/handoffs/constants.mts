/**
 * Defines the directory, inside the store's data directory, that holds the handoffs.
 */
export const HandoffsDirectoryName = 'handoffs';

/**
 * Defines the extension of a handoff file.
 */
export const HandoffFileExtension = '.md';

/**
 * Defines the suffix a handoff's file name carries once a session has claimed it.
 */
export const ClaimedHandoffSuffix = '.claimed';

/**
 * Defines the value a handoff writes for an absent frontmatter field or an empty section.
 */
export const HandoffAbsentValue = 'none';

/**
 * Defines the topic a handoff takes where its own topic holds no letter or digit.
 */
export const HandoffFallbackTopic = 'handoff';

/**
 * Defines the pattern matching each run of characters a topic's slug replaces with one hyphen.
 */
export const HandoffNonSlugRunPattern = /[^a-z0-9]+/g;

/**
 * Defines the pattern matching the hyphens at either end of a topic's slug.
 */
export const HandoffEdgeHyphenPattern = /^-+|-+$/g;

/**
 * Defines the titles of the sections of a handoff.
 */
export const HandoffSection = Object.freeze({
  Done: 'Done',
  Gotchas: 'Gotchas',
  Next: 'Next',
  OpenDecisions: 'Open Decisions',
  ReadFirst: 'Read First',
} as const);

export type HandoffSection = (typeof HandoffSection)[keyof typeof HandoffSection];

/**
 * Defines the keys of a handoff's frontmatter.
 */
export const HandoffFrontMatterKey = Object.freeze({
  Branch: 'branch',
  Created: 'created',
  PullRequest: 'pull-request',
  Repository: 'repository',
  Worktree: 'worktree',
} as const);

/**
 * Defines the operations of the handoff store that can fail.
 */
export const HandoffStoreFailureReason = Object.freeze({
  List: 'list',
  Write: 'write',
} as const);

/**
 * Defines the operation of the handoff store that failed.
 */
export type HandoffStoreFailureReason =
  (typeof HandoffStoreFailureReason)[keyof typeof HandoffStoreFailureReason];

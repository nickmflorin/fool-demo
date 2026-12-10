import type { StoredWriteCooldown } from './types.mts';

/**
 * Defines the directory under the machine-local data store that holds the write cooldown's file.
 */
export const WriteCooldownDirectoryName = 'github';

export const WriteCooldownFileName = 'write-cooldown.json';

/**
 * Defines the stored write cooldown with no block in effect and no refusal counted.
 */
export const EmptyStoredWriteCooldown: StoredWriteCooldown = { blockedUntil: null, refusals: 0 };

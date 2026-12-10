/**
 * Defines the roles a shard's files play: source files or spec files.
 */
export type ShardRole = 'source' | 'spec';

/**
 * Describes one comment or block a sweep found, with the text around it.
 */
export interface ShardItem {
  /**
   * The code around the item.
   */
  readonly context: string;
  readonly kind: string;
  /**
   * The one-based line the item starts on.
   */
  readonly line: number;
  readonly links?: readonly string[];
  /**
   * The repository-relative path of the file holding the item.
   */
  readonly path: string;
  readonly text: string;
}

/**
 * Defines one batch of items, all of one role, handed to a single agent.
 */
export interface Shard {
  /**
   * The distinct paths of the items.
   */
  readonly files: readonly string[];
  /**
   * The shard's one-based position among all shards.
   */
  readonly index: number;
  readonly items: readonly ShardItem[];
  readonly role: ShardRole;
}

/**
 * Defines the options that shape the cut into shards.
 */
export interface ShardOptions {
  /**
   * The item count past which a new shard starts.
   */
  readonly size?: number;
}

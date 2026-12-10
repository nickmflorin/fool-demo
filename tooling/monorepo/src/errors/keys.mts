import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

export interface KeyCollisionErrorConfig extends ToolingErrorConfig {
  readonly key: string;
}

/**
 * Thrown when two things would share a key, where a lookup needs each key to name one thing.
 */
export abstract class KeyCollisionError<
  C extends KeyCollisionErrorConfig = KeyCollisionErrorConfig,
> extends ToolingError<C> {
  public get key(): string {
    return this.config.key;
  }
}

export class DuplicateWorkspaceKeyError extends KeyCollisionError {
  protected describe(): string {
    return `Two workspaces reduce to the key "${this.key}".`;
  }
}

/**
 * Thrown when an identifier of a collection is also a key a node reads its own members through.
 */
export class ReservedPathKeyError extends KeyCollisionError {
  protected describe(): string {
    return `The identifier "${this.key}" is a member of a path node and cannot also name a child.`;
  }
}

/**
 * Thrown when a collection declares a named child under a key that is also one of its identifiers.
 */
export class CollidingPathKeyError extends KeyCollisionError {
  protected describe(): string {
    return `The child "${this.key}" of a collection is also one of its identifiers.`;
  }
}

export interface DuplicateIdKeyErrorConfig extends KeyCollisionErrorConfig {
  readonly values: readonly string[];
}

export class DuplicateIdKeyError extends KeyCollisionError<DuplicateIdKeyErrorConfig> {
  public get values(): readonly string[] {
    return this.config.values;
  }

  protected describe(): string {
    const names = this.values.join(' and ');
    return `${names} would share the identifier key "${this.key}"; give one a distinct key.`;
  }
}

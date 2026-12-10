import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type { AddHandoffOptions, HandoffPlacement } from './types.mts';

import { Paths } from '../../config/paths.mts';

import {
  ClaimedHandoffSuffix,
  HandoffFileExtension,
  HandoffsDirectoryName,
  HandoffStoreFailureReason,
} from './constants.mts';
import { HandoffStoreError } from './errors.mts';

/**
 * Owns the handoff files saved in the primary checkout's store.
 */
export class HandoffStore {
  readonly #primaryCheckoutRoot: string;

  private constructor(primaryCheckoutRoot: string) {
    this.#primaryCheckoutRoot = primaryCheckoutRoot;
  }

  /**
   * The slug of every saved handoff, claimed or not, or the error of a listing that failed.
   */
  public get slugs(): Result<readonly string[], HandoffStoreError> {
    if (!existsSync(this.directory)) {
      return { data: [] };
    }
    return this.listedSlugs();
  }

  private get directory(): string {
    return join(this.#primaryCheckoutRoot, Paths.store.data.path, HandoffsDirectoryName);
  }

  /**
   * Resolves a slug, from a base, that no saved handoff takes.
   */
  private freeSlug(base: string, taken: readonly string[]): string {
    const takenSlugs = new Set(taken);
    if (!takenSlugs.has(base)) {
      return base;
    }
    let counter = 2;
    while (takenSlugs.has(`${base}-${counter}`)) {
      counter += 1;
    }
    return `${base}-${counter}`;
  }

  /**
   * Lists the slugs of the handoffs in the store's directory.
   */
  private listedSlugs(): Result<readonly string[], HandoffStoreError> {
    try {
      return {
        data: readdirSync(this.directory)
          .filter(name => name.endsWith(HandoffFileExtension))
          .map(name =>
            name.slice(0, -HandoffFileExtension.length).replace(ClaimedHandoffSuffix, ''),
          ),
      };
    } catch (cause) {
      return {
        error: new HandoffStoreError({
          cause,
          path: this.directory,
          reason: HandoffStoreFailureReason.List,
        }),
      };
    }
  }

  /**
   * Writes a new handoff file, refusing to replace one that exists, and yields the error where the
   * write fails.
   */
  private writeText(path: string, text: string): HandoffStoreError | null {
    try {
      mkdirSync(this.directory, { recursive: true });
      writeFileSync(path, text, { flag: 'wx' });
      return null;
    } catch (cause) {
      return new HandoffStoreError({ cause, path, reason: HandoffStoreFailureReason.Write });
    }
  }

  public static at(primaryCheckoutRoot: string): HandoffStore {
    return new HandoffStore(primaryCheckoutRoot);
  }

  /**
   * Saves a handoff under a slug of its date and topic that no saved handoff takes.
   */
  public add({ date, handoff }: AddHandoffOptions): Result<HandoffPlacement, HandoffStoreError> {
    const { data, error } = this.slugs;
    if (error !== undefined) {
      return { error };
    }
    const slug = this.freeSlug(`${date}-${handoff.topic}`, data);
    const path = join(this.directory, `${slug}${HandoffFileExtension}`);
    const writeError = this.writeText(path, handoff.text);
    return writeError === null ? { data: { path, slug } } : { error: writeError };
  }
}

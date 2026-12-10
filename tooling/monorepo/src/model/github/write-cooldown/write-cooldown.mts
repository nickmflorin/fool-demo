import { randomUUID } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DateTime as LuxonDateTime } from 'luxon';
import { readText } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  StoredWriteCooldown,
  WriteCooldownDependencies,
  WriteCooldownLocation,
  WriteCooldownRefusal,
  WriteCooldownState,
} from './types.mts';
import type { DateTime } from 'luxon';

import {
  RateLimitDefaultRetrySeconds,
  RateLimitMaxPaceDoublings,
  RateLimitRefusalMemoryMs,
} from '../../../config/github.mts';
import { Paths } from '../../../config/paths.mts';
import { TimestampSchema } from '../reviews/ledger/index.mts';

import {
  EmptyStoredWriteCooldown,
  WriteCooldownDirectoryName,
  WriteCooldownFileName,
} from './constants.mts';
import { StoredWriteCooldownSchema } from './schemas.mts';

/**
 * Records the block GitHub's secondary rate limit puts on writes, and the pace a run of refusals
 * sets, in a store every session on the machine reads.
 *
 * GitHub's secondary rate limit blocks all content creation for the whole account, and a write sent
 * during the block lengthens it. Several sessions write through one account, so a refusal one of
 * them meets has to hold back the others' writes.
 *
 * The block lasts for the wait a refusal's `retry-after` header states, else until the rate limit's
 * reset where that time is still to come, else for a default wait that doubles with each refusal in
 * a run, which is the order GitHub's documentation sets.
 *
 * A failed read or write of the store warns and never fails, because this gate is never what stops
 * a write: a store it cannot read reads as no block.
 */
export class GitHubWriteCooldown {
  readonly #dependencies: WriteCooldownDependencies;

  private constructor(dependencies: WriteCooldownDependencies) {
    this.#dependencies = dependencies;
  }

  private blockedUntilOf({ blockedUntil }: StoredWriteCooldown): DateTime | null {
    return blockedUntil === null ? null : LuxonDateTime.fromISO(blockedUntil, { zone: 'utc' });
  }

  private read(): StoredWriteCooldown {
    const text = this.storedText();
    if (text === null) {
      return EmptyStoredWriteCooldown;
    }
    const { data, error } = parseJson(text);
    if (error !== undefined) {
      return this.unreadable(error);
    }
    const parsed = StoredWriteCooldownSchema.safeParse(data);
    return parsed.success ? parsed.data : this.unreadable(parsed.error);
  }

  /**
   * Counts the stored refusals that still count toward the pace, which is none once
   * {@link RateLimitRefusalMemoryMs} has passed since the stored block lifted.
   */
  private recentRefusalsOf(stored: StoredWriteCooldown): number {
    const blockedUntil = this.blockedUntilOf(stored);
    if (blockedUntil === null) {
      return stored.refusals;
    }
    const quietMs = this.#dependencies.now().diff(blockedUntil).toMillis();
    return quietMs > RateLimitRefusalMemoryMs ? 0 : stored.refusals;
  }

  private stateOf(stored: StoredWriteCooldown): WriteCooldownState {
    const blockedUntil = this.blockedUntilOf(stored);
    const isStanding =
      blockedUntil !== null && blockedUntil.toMillis() > this.#dependencies.now().toMillis();
    return {
      blockedUntil: isStanding ? stored.blockedUntil : null,
      paceMultiplier: 2 ** Math.min(this.recentRefusalsOf(stored), RateLimitMaxPaceDoublings),
    };
  }

  /**
   * Reads the store's text, or warns and returns null where the file cannot be read.
   */
  private storedText(): null | string {
    try {
      return readText(this.#dependencies.path);
    } catch (error) {
      /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
      console.warn(
        `The GitHub write cooldown at ${this.#dependencies.path} could not be read.`,
        error,
      );
      return null;
    }
  }

  /**
   * Warns that the store holds no cooldown that can be read, and returns the empty cooldown in its
   * place.
   */
  private unreadable(error: Error): StoredWriteCooldown {
    /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
    console.warn(
      `The GitHub write cooldown at ${this.#dependencies.path} holds no cooldown that can be read.`,
      error,
    );
    return EmptyStoredWriteCooldown;
  }

  private waitedUntilOf(
    { resetsAtEpochSeconds, retryAfterSeconds }: WriteCooldownRefusal,
    recentRefusals: number,
  ): DateTime {
    const now = this.#dependencies.now();
    if (retryAfterSeconds !== null) {
      return now.plus({ seconds: retryAfterSeconds });
    }
    if (resetsAtEpochSeconds !== null) {
      const reset = LuxonDateTime.fromSeconds(resetsAtEpochSeconds, { zone: 'utc' });
      if (reset.toMillis() > now.toMillis()) {
        return reset;
      }
    }
    return now.plus({
      seconds:
        RateLimitDefaultRetrySeconds * 2 ** Math.min(recentRefusals, RateLimitMaxPaceDoublings),
    });
  }

  private write(stored: StoredWriteCooldown): void {
    const temporaryPath = `${this.#dependencies.path}.${randomUUID()}.tmp`;

    try {
      mkdirSync(dirname(this.#dependencies.path), { recursive: true });
      writeFileSync(temporaryPath, `${JSON.stringify(stored)}\n`);
      renameSync(temporaryPath, this.#dependencies.path);
    } catch (error) {
      /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
      console.warn(
        `The GitHub write cooldown at ${this.#dependencies.path} could not be written.`,
        error,
      );
    }
  }

  public static at({ checkoutRoot, now }: WriteCooldownLocation): GitHubWriteCooldown {
    return new GitHubWriteCooldown({
      now,
      path: join(
        checkoutRoot,
        Paths.store.data.path,
        WriteCooldownDirectoryName,
        WriteCooldownFileName,
      ),
    });
  }

  public recordCompletion(): void {
    const { blockedUntil } = this.stateOf(this.read());
    this.write({ blockedUntil, refusals: 0 });
  }

  public recordRefusal(refusal: WriteCooldownRefusal): WriteCooldownState {
    const stored = this.read();
    const refusals = this.recentRefusalsOf(stored);
    const waited = this.waitedUntilOf(refusal, refusals);
    const standing = this.blockedUntilOf(stored);
    const resumeAt =
      standing !== null && standing.toMillis() > waited.toMillis() ? standing : waited;
    const next = {
      blockedUntil: TimestampSchema.parse(resumeAt.toUTC().toISO()),
      refusals: refusals + 1,
    };

    this.write(next);
    return this.stateOf(next);
  }

  public state(): WriteCooldownState {
    return this.stateOf(this.read());
  }
}

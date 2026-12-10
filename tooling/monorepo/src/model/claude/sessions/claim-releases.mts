import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  ClaimReleaseQuery,
  ClaimReleaseRecordOptions,
  IClaimReleases,
  StoredClaimReleases,
} from './types.mts';

import { Paths } from '../../../config/paths.mts';

import {
  ClaimReleaseFailureReason,
  ClaimReleaseFileExtension,
  ClaimReleasesDirectoryName,
} from './constants.mts';
import { ClaimReleaseFailedError } from './errors.mts';
import { ClaimReleaseSessionIdSchema, StoredClaimReleasesSchema } from './schemas.mts';

/**
 * Owns the record of when each session released its claim on a branch, kept in one file per
 * session under a checkout's store.
 */
export class ClaimReleases implements IClaimReleases {
  readonly #directory: string;
  readonly #releasesByFile = new Map<string, StoredClaimReleases>();

  private constructor(directory: string) {
    this.#directory = directory;
  }

  private fileOf(sessionId: string): Result<string, ClaimReleaseFailedError> {
    const parsed = ClaimReleaseSessionIdSchema.safeParse(sessionId);
    return parsed.success
      ? { data: join(this.#directory, `${parsed.data}${ClaimReleaseFileExtension}`) }
      : {
          error: new ClaimReleaseFailedError({
            cause: parsed.error,
            reason: ClaimReleaseFailureReason.InvalidSessionId,
            sessionId,
          }),
        };
  }

  private read(file: string): StoredClaimReleases {
    const text = this.storedText(file);
    if (text === null) {
      return {};
    }
    const { data, error } = parseJson(text);
    if (error !== undefined) {
      return this.unreadable(file, error);
    }
    const parsed = StoredClaimReleasesSchema.safeParse(data);
    return parsed.success ? parsed.data : this.unreadable(file, parsed.error);
  }

  private storedText(file: string): null | string {
    try {
      return readText(file);
    } catch (error) {
      /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
      console.warn(`The claim releases at ${file} could not be read.`, error);
      return null;
    }
  }

  private unreadable(file: string, error: Error): StoredClaimReleases {
    /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
    console.warn(`The claim releases at ${file} hold no release that can be read.`, error);
    return {};
  }

  public static at(primaryCheckoutRoot: string): ClaimReleases {
    return new ClaimReleases(
      join(primaryCheckoutRoot, Paths.store.data.path, ClaimReleasesDirectoryName),
    );
  }

  /**
   * Records a session's release of its claim on each of the branches at one time, keeping the
   * releases it recorded before, and returns every release the session's file now holds.
   */
  public record({
    branches,
    releasedAt,
    sessionId,
  }: ClaimReleaseRecordOptions): Result<StoredClaimReleases, ClaimReleaseFailedError> {
    const file = this.fileOf(sessionId);
    if (file.error !== undefined) {
      return file;
    }
    const stamp = releasedAt.toUTC().toISO();
    const releases: StoredClaimReleases = {
      ...this.read(file.data),
      ...Object.fromEntries(branches.map(branch => [branch, stamp])),
    };
    const temporaryPath = `${file.data}.${randomUUID()}.tmp`;

    try {
      mkdirSync(dirname(file.data), { recursive: true });
      writeFileSync(temporaryPath, `${JSON.stringify(releases)}\n`);
      renameSync(temporaryPath, file.data);
    } catch (error) {
      return {
        error: new ClaimReleaseFailedError({
          cause: error,
          reason: ClaimReleaseFailureReason.Unwritable,
          sessionId,
        }),
      };
    } finally {
      if (existsSync(temporaryPath)) {
        rmSync(temporaryPath);
      }
    }
    this.#releasesByFile.set(file.data, releases);
    return { data: releases };
  }

  public releasedAt({ branch, sessionId }: ClaimReleaseQuery): null | string {
    const file = this.fileOf(sessionId);
    if (file.error !== undefined) {
      return null;
    }
    const releases = this.#releasesByFile.get(file.data) ?? this.read(file.data);
    this.#releasesByFile.set(file.data, releases);
    return releases[branch] ?? null;
  }
}

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { Duration } from 'luxon';
import { writeAtomically } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type { SessionTranscript } from '../session-transcript.mts';
import type {
  ISessionRecordCache,
  SessionRecord,
  SessionRecordCacheAtOptions,
  StoredSessionRecord,
} from './types.mts';

import { Paths } from '../../../config/paths.mts';
import { EndedSessionLookbackDays } from '../../../config/sessions.mts';
import { Lazy } from '../../base/lazy.mts';

import { BranchSessions } from './branch-sessions.mts';
import {
  SessionRecordCacheDirectoryName,
  SessionRecordCacheFileExtension,
  SessionRecordCacheKeyHash,
  SessionRecordCacheVersion,
} from './constants.mts';
import { StoredSessionRecordSchema } from './schemas.mts';

const storedTextAt = (file: string): null | string => {
  try {
    return readFileSync(file, 'utf8');
  } catch (error) {
    /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
    console.warn(`The session record cached at ${file} could not be read.`, error);
    return null;
  }
};

const unreadable = (file: string, error: Error): null => {
  /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
  console.warn(`The session record cached at ${file} holds no entry that can be read.`, error);
  return null;
};

const storedAt = (file: string): null | StoredSessionRecord => {
  if (!existsSync(file)) {
    return null;
  }
  const text = storedTextAt(file);
  if (text === null) {
    return null;
  }
  const { data, error } = parseJson(text);
  if (error !== undefined) {
    return unreadable(file, error);
  }
  const parsed = StoredSessionRecordSchema.safeParse(data);
  return parsed.success ? parsed.data : unreadable(file, parsed.error);
};

const store = (file: string, entry: StoredSessionRecord): void => {
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeAtomically({ path: file, text: `${JSON.stringify(entry)}\n` });
  } catch (error) {
    /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
    console.warn(`The session record could not be cached at ${file}.`, error);
  }
};

/**
 * Stores the {@link SessionRecord} derived from each session transcript in the checkout's store,
 * and reuses it while the transcript's path, size and modification time are unchanged.
 *
 * Its first read prunes each stored record whose transcript is gone or older than the lookback,
 * since the store is keyed by a hash of the transcript's path and nothing else removes it.
 */
export class SessionRecordCache implements ISessionRecordCache {
  readonly #directory: Lazy<string>;

  private constructor(directory: string, now: () => number) {
    this.#directory = new Lazy(() => {
      SessionRecordCache.#pruneStale({
        cutoffMs: now() - Duration.fromObject({ days: EndedSessionLookbackDays }).toMillis(),
        directory,
      });
      return directory;
    });
  }

  static #pruneStale({ cutoffMs, directory }: { cutoffMs: number; directory: string }): void {
    if (!existsSync(directory)) {
      return;
    }
    try {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(SessionRecordCacheFileExtension)) {
          continue;
        }
        const file = join(directory, entry.name);
        const stored = storedAt(file);
        if (stored === null || stored.mtimeMs < cutoffMs || !existsSync(stored.path)) {
          rmSync(file, { force: true });
        }
      }
    } catch (error) {
      /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
      console.warn(`The session records cached under ${directory} could not be pruned.`, error);
    }
  }

  private fileOf(transcriptPath: string): string {
    const name = createHash(SessionRecordCacheKeyHash).update(transcriptPath).digest('hex');
    return join(this.#directory.value, `${name}${SessionRecordCacheFileExtension}`);
  }

  /**
   * Builds the cache over the store of the checkout at the given root.
   */
  public static at(
    checkoutRoot: string,
    { now = Date.now }: SessionRecordCacheAtOptions = {},
  ): SessionRecordCache {
    return new SessionRecordCache(
      join(
        checkoutRoot,
        Paths.store.data.path,
        SessionRecordCacheDirectoryName,
        SessionRecordCacheVersion,
      ),
      now,
    );
  }

  public recordOf(transcript: SessionTranscript): SessionRecord {
    const file = this.fileOf(transcript.path);
    const { mtimeMs, size } = statSync(transcript.path);
    const stored = storedAt(file);
    if (stored?.path === transcript.path && stored.size === size && stored.mtimeMs === mtimeMs) {
      return stored.record;
    }
    const record = BranchSessions.recordOf(transcript);
    store(file, { mtimeMs, path: transcript.path, record, size });
    return record;
  }
}

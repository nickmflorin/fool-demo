import type { Result } from '@tooling/lib/errors';

import type { LedgerAvailability } from '../enums.mts';
import type { LedgerKey } from './key.mts';
import type { ItemKey, QuarantineMarkerRecord, ReviewLedgerRecord, RoundId } from './record.mts';
import type {
  LedgerBusy,
  LedgerConflict,
  LedgerLockNotHeld,
  LedgerUnreadable,
} from '../errors/index.mts';
import type { LedgerLockSchema } from '../schemas.mts';
import type { DateTime } from 'luxon';
import type { z } from 'zod';

export type LedgerLock = z.infer<typeof LedgerLockSchema>;

/**
 * Defines the review body and the questions one round composed.
 */
export interface RoundTexts {
  readonly questions: string;
  readonly reviewBody: string;
}

/**
 * Defines a ledger as the store found it: its record where it is present, and its quarantine marker
 * where its corrupt file was moved aside.
 */
export type StoredLedger =
  | {
      readonly availability: typeof LedgerAvailability.Absent;
      readonly record?: never;
    }
  | {
      readonly availability: typeof LedgerAvailability.Newer;
      readonly record?: never;
    }
  | {
      readonly availability: typeof LedgerAvailability.Present;
      readonly record: ReviewLedgerRecord;
    }
  | {
      readonly availability: typeof LedgerAvailability.Quarantined;
      readonly record: QuarantineMarkerRecord;
    };

/**
 * Defines a ledger file that parses: a present ledger with its record, or one written by a newer
 * schema version with that version.
 */
export type ParsedLedger =
  | {
      readonly availability: typeof LedgerAvailability.Newer;
      readonly record?: never;
      readonly schemaVersion: number;
    }
  | {
      readonly availability: typeof LedgerAvailability.Present;
      readonly record: ReviewLedgerRecord;
      readonly schemaVersion?: never;
    };

/**
 * Defines a request to save a ledger record together with the item bodies and the round texts it
 * adds.
 */
export interface LedgerSaveRequest {
  readonly bodies: ReadonlyMap<ItemKey, string>;
  /**
   * The revision the stored ledger must be at for the save to proceed, or `null` for a ledger
   * never saved.
   */
  readonly expectedRevision: null | number;
  readonly key: LedgerKey;
  readonly record: ReviewLedgerRecord;
  readonly roundTexts: ReadonlyMap<RoundId, RoundTexts>;
  /**
   * The session saving, which must hold the ledger's lock.
   */
  readonly sessionId: string;
}

/**
 * Defines a request to take a ledger's lock for a session.
 */
export interface LedgerAcquireRequest {
  readonly key: LedgerKey;
  readonly sessionId: string;
}

/**
 * Defines a request to load a ledger for a session.
 */
export interface LedgerLoadRequest {
  readonly key: LedgerKey;
  readonly sessionId: string;
}

/**
 * Defines a request to free the ledger lock a session holds.
 */
export interface LedgerReleaseRequest {
  readonly key: LedgerKey;
  readonly sessionId: string;
}

/**
 * Defines a store of review ledgers, their item bodies, their rounds' review bodies and questions,
 * and the lock that admits one writer per ledger.
 */
export interface ILedgerStore {
  /**
   * Takes a ledger's lock for a session, adopting a lock whose holder has abandoned it.
   */
  acquire(request: LedgerAcquireRequest): Result<LedgerLock, LedgerBusy>;
  /**
   * Lists the keys of the ledgers the store holds for one owner and repository.
   *
   * GitHub's comment-edit routes name no pull request, so a write naming only a comment id can be
   * matched to its ledger only by listing every ledger of the repository.
   */
  keys(repository: Omit<LedgerKey, 'pullRequest'>): LedgerKey[];
  /**
   * Loads a ledger as the store finds it, which is absent, present, written by a newer schema
   * version, or quarantined where its file was corrupt and has been moved aside, leaving a marker
   * in its place that names where the file went.
   *
   * @returns {Result<StoredLedger, LedgerUnreadable>}
   *   The ledger as found, or the failure where an I/O failure keeps the file from being read,
   *   another session holds the lock a corrupt file's quarantine needs, or the move aside fails.
   */
  load(request: LedgerLoadRequest): Result<StoredLedger, LedgerUnreadable>;
  read(key: LedgerKey): Result<null | ReviewLedgerRecord, LedgerUnreadable>;
  readBody(key: LedgerKey, item: ItemKey): null | string;
  readRoundTexts(key: LedgerKey, round: RoundId): null | RoundTexts;
  release(request: LedgerReleaseRequest): void;
  remove(key: LedgerKey): void;
  removeBody(key: LedgerKey, item: ItemKey): void;
  /**
   * Saves a ledger record and the item bodies and round texts it adds, refusing a session that does
   * not hold the ledger's lock, a request whose expected revision is not the stored one, and a
   * stored ledger that cannot be read.
   */
  save(
    request: LedgerSaveRequest,
  ): Result<ReviewLedgerRecord, LedgerConflict | LedgerLockNotHeld | LedgerUnreadable>;
}

/**
 * Defines the process and the clock a ledger store takes and judges its locks against.
 */
export interface LedgerStoreEnvironment {
  readonly isProcessAlive: (processId: number) => boolean;
  readonly now: () => DateTime;
  readonly processId: number;
}

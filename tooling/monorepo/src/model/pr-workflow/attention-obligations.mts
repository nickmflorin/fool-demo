import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { DateTime } from 'luxon';
import { z } from 'zod';
import type { Result } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  AttentionObligation,
  AttentionObligationsAtOptions,
  DeferAttentionObligationOptions,
  StoredAttentionObligation,
} from './types.mts';

import { Paths } from '../../config/paths.mts';
import { StopHoldLimit } from '../../config/pull-requests/attention.mts';
import { ClaimReleaseSessionIdSchema } from '../claude/sessions/schemas.mts';

import {
  AttentionObligationFailureReason,
  AttentionObligationKind,
  AttentionObligationsDirectoryName,
  AttentionObligationsFileExtension,
} from './constants.mts';
import { AttentionObligationsFailedError } from './errors.mts';

const StoredAttentionObligationsSchema = z
  .array(
    z.object({
      deferredReason: z.string().min(1).nullable(),
      discharged: z.boolean(),
      holds: z.number().int().nonnegative(),
      id: z.string().min(1),
      kind: z.enum([AttentionObligationKind.Rebase, AttentionObligationKind.Restack]),
      pullRequest: z.number().int().positive(),
      recordedAt: z.string().default(''),
    }),
  )
  .readonly();

/**
 * Owns the attention obligations of one session on one branch, which live in a JSON file in the
 * primary checkout's store, and lists the open ones and the owed rebases.
 *
 * It discharges every undischarged rebase, a deferred one included, that a given set of kept
 * obligations does not name, so the next conflict records a fresh obligation. It also discharges
 * the restacks a predicate reports done, and writes only where one is.
 *
 * Each stored obligation carries the time it was recorded, kept while the entry stays stored and
 * set afresh where a discharged obligation is recorded again. A file that is absent reads as no
 * obligations.
 *
 * {@link AttentionObligations.holdsStop} is true only while an obligation is open, not deferred and
 * held fewer than {@link StopHoldLimit} times. It reads false where the file cannot be read, so an
 * unreadable store never holds a stop.
 */
export class AttentionObligations {
  readonly #branch: string;
  readonly #primaryCheckoutRoot: string;
  readonly #sessionId: string;

  private constructor({ branch, primaryCheckoutRoot, sessionId }: AttentionObligationsAtOptions) {
    this.#branch = branch;
    this.#primaryCheckoutRoot = primaryCheckoutRoot;
    this.#sessionId = sessionId;
  }

  static #holdsStop(obligation: StoredAttentionObligation): boolean {
    return AttentionObligations.#isOpen(obligation) && obligation.holds < StopHoldLimit;
  }

  static #isOpen({ deferredReason, discharged }: StoredAttentionObligation): boolean {
    return !discharged && deferredReason === null;
  }

  static #isOwedRebase(obligation: StoredAttentionObligation): boolean {
    switch (obligation.kind) {
      case AttentionObligationKind.Rebase:
        return AttentionObligations.#isOpen(obligation);
      case AttentionObligationKind.Restack:
        return false;
    }
  }

  static #isUndischargedRebase(obligation: StoredAttentionObligation): boolean {
    switch (obligation.kind) {
      case AttentionObligationKind.Rebase:
        return !obligation.discharged;
      case AttentionObligationKind.Restack:
        return false;
    }
  }

  static #isUndischargedRestack(obligation: StoredAttentionObligation): boolean {
    switch (obligation.kind) {
      case AttentionObligationKind.Rebase:
        return false;
      case AttentionObligationKind.Restack:
        return !obligation.discharged;
    }
  }

  #change(
    change: (
      stored: readonly StoredAttentionObligation[],
    ) => Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError>,
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    const file = this.#fileOf();
    if (file.error !== undefined) {
      return file;
    }
    const stored = this.#stored(file.data);
    if (stored.error !== undefined) {
      return stored;
    }
    const next = change(stored.data);
    if (next.error !== undefined) {
      return next;
    }
    return this.#write({ file: file.data, obligations: next.data });
  }

  #failure(
    reason: AttentionObligationFailureReason,
    cause: unknown,
  ): AttentionObligationsFailedError {
    return new AttentionObligationsFailedError({
      branch: this.#branch,
      cause,
      reason,
      sessionId: this.#sessionId,
    });
  }

  #fileOf(): Result<string, AttentionObligationsFailedError> {
    const parsed = ClaimReleaseSessionIdSchema.safeParse(this.#sessionId);
    return parsed.success
      ? {
          data: join(
            this.#primaryCheckoutRoot,
            Paths.store.data.path,
            AttentionObligationsDirectoryName,
            encodeURIComponent(this.#branch),
            `${parsed.data}${AttentionObligationsFileExtension}`,
          ),
        }
      : { error: this.#failure(AttentionObligationFailureReason.InvalidSessionId, parsed.error) };
  }

  #parsed(
    text: string,
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    const { data, error } = parseJson(text);
    if (error !== undefined) {
      return { error: this.#failure(AttentionObligationFailureReason.Unreadable, error) };
    }
    const parsed = StoredAttentionObligationsSchema.safeParse(data);
    return parsed.success
      ? { data: parsed.data }
      : { error: this.#failure(AttentionObligationFailureReason.Unreadable, parsed.error) };
  }

  #stored(
    file: string,
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    try {
      const text = readText(file);
      return text === null ? { data: [] } : this.#parsed(text);
    } catch (error) {
      return { error: this.#failure(AttentionObligationFailureReason.Unreadable, error) };
    }
  }

  #updated(
    id: string,
    update: (obligation: StoredAttentionObligation) => StoredAttentionObligation,
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    return this.#change(stored =>
      stored.some(obligation => obligation.id === id)
        ? {
            data: stored.map(obligation =>
              obligation.id === id ? update(obligation) : obligation,
            ),
          }
        : { error: this.#failure(AttentionObligationFailureReason.UnknownObligation, id) },
    );
  }

  #write({
    file,
    obligations,
  }: {
    readonly file: string;
    readonly obligations: readonly StoredAttentionObligation[];
  }): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    const temporaryPath = `${file}.${randomUUID()}.tmp`;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(temporaryPath, `${JSON.stringify(obligations)}\n`);
      renameSync(temporaryPath, file);
    } catch (error) {
      return { error: this.#failure(AttentionObligationFailureReason.Unwritable, error) };
    } finally {
      if (existsSync(temporaryPath)) {
        rmSync(temporaryPath);
      }
    }
    return { data: obligations };
  }

  public static at(options: AttentionObligationsAtOptions): AttentionObligations {
    return new AttentionObligations(options);
  }

  public defer({
    id,
    reason,
  }: DeferAttentionObligationOptions): Result<
    readonly StoredAttentionObligation[],
    AttentionObligationsFailedError
  > {
    if (reason.trim() === '') {
      return { error: this.#failure(AttentionObligationFailureReason.InvalidReason, reason) };
    }
    return this.#updated(id, obligation => ({ ...obligation, deferredReason: reason.trim() }));
  }

  public discharge(
    id: string,
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    return this.#updated(id, obligation => ({ ...obligation, discharged: true }));
  }

  public dischargeRebasesOutside(
    kept: readonly AttentionObligation[],
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    const keptIds = new Set(kept.map(({ id }) => id));
    return this.#change(stored => ({
      data: stored.map(obligation =>
        AttentionObligations.#isUndischargedRebase(obligation) && !keptIds.has(obligation.id)
          ? { ...obligation, discharged: true }
          : obligation,
      ),
    }));
  }

  public dischargeRestacksWhere(
    isRestacked: (pullRequest: number) => boolean,
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    const listed = this.list();
    if (listed.error !== undefined) {
      return listed;
    }
    const restackedIds = new Set(
      listed.data.flatMap(obligation =>
        AttentionObligations.#isUndischargedRestack(obligation) &&
        isRestacked(obligation.pullRequest)
          ? [obligation.id]
          : [],
      ),
    );
    if (restackedIds.size === 0) {
      return listed;
    }
    return this.#change(stored => ({
      data: stored.map(obligation =>
        restackedIds.has(obligation.id) ? { ...obligation, discharged: true } : obligation,
      ),
    }));
  }

  public holdsStop(): boolean {
    const { data = [] } = this.list();
    return data.some(AttentionObligations.#holdsStop);
  }

  public list(): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    const file = this.#fileOf();
    return file.error === undefined ? this.#stored(file.data) : file;
  }

  public open(): readonly StoredAttentionObligation[] {
    const { data = [] } = this.list();
    return data.filter(AttentionObligations.#isOpen);
  }

  public owedRebases(): readonly StoredAttentionObligation[] {
    const { data = [] } = this.list();
    return data.filter(AttentionObligations.#isOwedRebase);
  }

  public record(
    obligations: readonly AttentionObligation[],
  ): Result<readonly StoredAttentionObligation[], AttentionObligationsFailedError> {
    return this.#change(stored => {
      const incoming = new Set(obligations.map(({ id }) => id));
      const kept = stored.filter(({ discharged, id }) => !(discharged && incoming.has(id)));
      const present = new Set(kept.map(({ id }) => id));
      return {
        data: [
          ...kept,
          ...obligations
            .filter(({ id }) => !present.has(id))
            .map(obligation => ({
              ...obligation,
              deferredReason: null,
              discharged: false,
              holds: 0,
              recordedAt: DateTime.now().toISO(),
            })),
        ],
      };
    });
  }

  public recordHold(): Result<
    readonly StoredAttentionObligation[],
    AttentionObligationsFailedError
  > {
    return this.#change(stored => ({
      data: stored.map(obligation =>
        AttentionObligations.#holdsStop(obligation)
          ? { ...obligation, holds: obligation.holds + 1 }
          : obligation,
      ),
    }));
  }
}

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { readText, writeAtomically } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  PullRequestStatusBoardLocation,
  PullRequestStatusBoardReadFailureReason,
  PullRequestStatusBoardWriteFailureReason,
  PullRequestStatusEntryInput,
  StoredPullRequestStatusBoard,
  StoredPullRequestStatusEntry,
} from './types.mts';
import type { DateTime } from 'luxon';

import { Paths } from '../../../../config/paths.mts';
import { PullRequestStatusDirectoryNames } from '../../../../config/pull-requests/orchestration.mts';

import {
  PullRequestStatusBoardFailureReason,
  PullRequestStatusFileExtension,
} from './constants.mts';
import { PullRequestStatusBoardError } from './errors.mts';
import { PullRequestStatusEntry } from './pull-request-status-entry.mts';
import {
  PullRequestStatusSessionIdSchema,
  StoredPullRequestStatusBoardSchema,
} from './schemas.mts';

/**
 * Owns one orchestrating session's board of the pull requests it is working on, stored as a file in
 * the primary checkout's store.
 */
export class PullRequestStatusBoard {
  readonly #file: Result<
    string,
    PullRequestStatusBoardError<typeof PullRequestStatusBoardFailureReason.InvalidSessionId>
  >;
  readonly #sessionId: string;

  private constructor(
    file: Result<
      string,
      PullRequestStatusBoardError<typeof PullRequestStatusBoardFailureReason.InvalidSessionId>
    >,
    sessionId: string,
  ) {
    this.#file = file;
    this.#sessionId = sessionId;
  }

  private static order(left: PullRequestStatusEntry, right: PullRequestStatusEntry): number {
    if (left.queuePosition === null) {
      return right.queuePosition === null ? left.number - right.number : -1;
    }
    if (right.queuePosition === null) {
      return 1;
    }
    return left.queuePosition - right.queuePosition || left.number - right.number;
  }

  private failure<Reason extends PullRequestStatusBoardFailureReason>(
    reason: Reason,
    cause?: unknown,
  ): PullRequestStatusBoardError<Reason> {
    return new PullRequestStatusBoardError({ cause, reason, sessionId: this.#sessionId });
  }

  private load(
    file: string,
  ): Result<
    readonly StoredPullRequestStatusEntry[],
    PullRequestStatusBoardError<
      | typeof PullRequestStatusBoardFailureReason.Absent
      | typeof PullRequestStatusBoardFailureReason.Unreadable
    >
  > {
    const text = this.textOf(file);
    if (text.error !== undefined) {
      return text;
    }
    const json = parseJson(text.data);
    if (json.error !== undefined) {
      return { error: this.failure(PullRequestStatusBoardFailureReason.Unreadable, json.error) };
    }
    const parsed = StoredPullRequestStatusBoardSchema.safeParse(json.data);
    return parsed.success
      ? { data: parsed.data.entries }
      : { error: this.failure(PullRequestStatusBoardFailureReason.Unreadable, parsed.error) };
  }

  private recordableEntries(
    file: string,
  ): Result<
    readonly StoredPullRequestStatusEntry[],
    PullRequestStatusBoardError<typeof PullRequestStatusBoardFailureReason.Unreadable>
  > {
    const loaded = this.load(file);
    if (loaded.error === undefined) {
      return loaded;
    }
    switch (loaded.error.reason) {
      case PullRequestStatusBoardFailureReason.Absent:
        return { data: [] };
      case PullRequestStatusBoardFailureReason.Unreadable:
        return {
          error: this.failure(PullRequestStatusBoardFailureReason.Unreadable, loaded.error.cause),
        };
    }
  }

  private textOf(
    file: string,
  ): Result<
    string,
    PullRequestStatusBoardError<
      | typeof PullRequestStatusBoardFailureReason.Absent
      | typeof PullRequestStatusBoardFailureReason.Unreadable
    >
  > {
    try {
      const text = readText(file);
      return text === null
        ? { error: this.failure(PullRequestStatusBoardFailureReason.Absent) }
        : { data: text };
    } catch (error) {
      return { error: this.failure(PullRequestStatusBoardFailureReason.Unreadable, error) };
    }
  }

  private write(
    file: string,
    entries: readonly StoredPullRequestStatusEntry[],
  ): Result<
    readonly StoredPullRequestStatusEntry[],
    PullRequestStatusBoardError<typeof PullRequestStatusBoardFailureReason.Unwritable>
  > {
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeAtomically({
        path: file,
        text: `${JSON.stringify({ entries } satisfies StoredPullRequestStatusBoard)}\n`,
      });
    } catch (error) {
      return { error: this.failure(PullRequestStatusBoardFailureReason.Unwritable, error) };
    }
    return { data: entries };
  }

  /**
   * Builds the board of a session over the primary checkout's store, reading nothing until asked.
   */
  public static at({
    primaryCheckoutRoot,
    sessionId,
  }: PullRequestStatusBoardLocation): PullRequestStatusBoard {
    const parsed = PullRequestStatusSessionIdSchema.safeParse(sessionId);
    return new PullRequestStatusBoard(
      parsed.success
        ? {
            data: join(
              primaryCheckoutRoot,
              Paths.store.data.path,
              ...PullRequestStatusDirectoryNames,
              `${parsed.data}${PullRequestStatusFileExtension}`,
            ),
          }
        : {
            error: new PullRequestStatusBoardError({
              cause: parsed.error,
              reason: PullRequestStatusBoardFailureReason.InvalidSessionId,
              sessionId,
            }),
          },
      sessionId,
    );
  }

  /**
   * Removes a pull request's entry from the board and returns the entries left. It writes nothing
   * where the board's file is absent, returning none, or cannot be read, returning the failure.
   */
  public drop(
    number: number,
  ): Result<
    readonly PullRequestStatusEntry[],
    PullRequestStatusBoardError<PullRequestStatusBoardWriteFailureReason>
  > {
    if (this.#file.error !== undefined) {
      return this.#file;
    }
    const loaded = this.load(this.#file.data);
    if (loaded.error !== undefined) {
      switch (loaded.error.reason) {
        case PullRequestStatusBoardFailureReason.Absent:
          return { data: [] };
        case PullRequestStatusBoardFailureReason.Unreadable:
          return {
            error: this.failure(PullRequestStatusBoardFailureReason.Unreadable, loaded.error.cause),
          };
      }
    }
    const written = this.write(
      this.#file.data,
      loaded.data.filter(entry => entry.number !== number),
    );
    return written.error === undefined
      ? { data: written.data.map(entry => PullRequestStatusEntry.of(entry)) }
      : written;
  }

  /**
   * Renders one line per entry, the running pull requests first and the rest in queue order, or the
   * failure's message where the board cannot be read.
   */
  public lines(now: DateTime<true>): readonly string[] {
    const entries = this.read();
    if (entries.error !== undefined) {
      return [entries.error.message];
    }
    return entries.data
      .toSorted((left, right) => PullRequestStatusBoard.order(left, right))
      .map(entry => entry.line(now));
  }

  /**
   * Reads the board's entries from its file, afresh on every call.
   */
  public read(): Result<
    readonly PullRequestStatusEntry[],
    PullRequestStatusBoardError<PullRequestStatusBoardReadFailureReason>
  > {
    if (this.#file.error !== undefined) {
      return this.#file;
    }
    const loaded = this.load(this.#file.data);
    return loaded.error === undefined
      ? { data: loaded.data.map(entry => PullRequestStatusEntry.of(entry)) }
      : loaded;
  }

  /**
   * Records an event for a pull request, replacing its entry and keeping its last title and its
   * last issue where the update names none.
   *
   * A board whose file is absent is written afresh, holding the one entry. One whose file cannot be
   * read is left as it is, and the failure is returned, so no other pull request's entry is lost.
   */
  public record(
    { event, status }: PullRequestStatusEntryInput,
    now: DateTime<true>,
  ): Result<
    PullRequestStatusEntry,
    PullRequestStatusBoardError<PullRequestStatusBoardWriteFailureReason>
  > {
    if (this.#file.error !== undefined) {
      return this.#file;
    }
    const entries = this.recordableEntries(this.#file.data);
    if (entries.error !== undefined) {
      return entries;
    }
    // <--- DEMO ONLY ---> implement: the issue an entry keeps across updates
    const earlier = entries.data.find(other => other.number === status.number);
    const entry: StoredPullRequestStatusEntry = {
      ...status,
      issue: status.issue ?? earlier?.issue ?? null,
      lastEvent: { at: now.toUTC().toISO(), text: event },
      title: status.title ?? earlier?.title ?? null,
    };
    const written = this.write(this.#file.data, [
      ...entries.data.filter(other => other.number !== status.number),
      entry,
    ]);
    return written.error === undefined ? { data: PullRequestStatusEntry.of(entry) } : written;
  }
}

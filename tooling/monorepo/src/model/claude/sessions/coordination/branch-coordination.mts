import { randomUUID } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { readText } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  BranchCoordinationAtOptions,
  BranchCoordinationEvent,
  BranchCoordinationEventInput,
  UnreadBranchCoordinationEvents,
} from './types.mts';
import type { DateTime } from 'luxon';

import { Paths } from '../../../../config/paths.mts';
import { ClaimReleaseSessionIdSchema } from '../schemas.mts';

import {
  BranchCoordinationDirectoryName,
  BranchCoordinationEventKind,
  BranchCoordinationEventsFileName,
  BranchCoordinationFailureReason,
  BranchCoordinationReadFileExtension,
  BranchCoordinationReadsDirectoryName,
} from './constants.mts';
import { BranchCoordinationFailedError } from './errors.mts';
import { BranchCoordinationEventSchema, BranchCoordinationReadPositionSchema } from './schemas.mts';

/**
 * Records the events the sessions of a branch coordinate through, the position each session has
 * read them up to, and which live session owns the branch.
 */
export class BranchCoordination {
  readonly #branch: string;
  readonly #now: () => DateTime<true>;
  readonly #primaryCheckoutRoot: string;

  private constructor({ branch, now, primaryCheckoutRoot }: BranchCoordinationAtOptions) {
    this.#branch = branch;
    this.#now = now;
    this.#primaryCheckoutRoot = primaryCheckoutRoot;
  }

  /**
   * The directory of the branch's coordination files, named by the branch percent-encoded because
   * branch names contain slashes.
   */
  private get directory(): string {
    return join(
      this.#primaryCheckoutRoot,
      Paths.store.data.path,
      BranchCoordinationDirectoryName,
      encodeURIComponent(this.#branch),
    );
  }

  private get eventsFile(): string {
    return join(this.directory, BranchCoordinationEventsFileName);
  }

  private eventOf(line: string): readonly BranchCoordinationEvent[] {
    const { data, error } = parseJson(line);
    if (error !== undefined) {
      return [];
    }
    const parsed = BranchCoordinationEventSchema.safeParse(data);
    return parsed.success ? [parsed.data] : [];
  }

  private failure(
    reason: BranchCoordinationFailureReason,
    cause: unknown,
    sessionId: string,
  ): BranchCoordinationFailedError {
    return new BranchCoordinationFailedError({
      branch: this.#branch,
      cause,
      reason,
      sessionId,
    });
  }

  private positionOf(file: string): number {
    const text = this.storedText(file);
    if (text === null) {
      return 0;
    }
    const { data, error } = parseJson(text);
    if (error !== undefined) {
      return 0;
    }
    const parsed = BranchCoordinationReadPositionSchema.safeParse(data);
    return parsed.success ? parsed.data.position : 0;
  }

  private readsFileOf(sessionId: string): Result<string, BranchCoordinationFailedError> {
    const parsed = ClaimReleaseSessionIdSchema.safeParse(sessionId);
    return parsed.success
      ? {
          data: join(
            this.directory,
            BranchCoordinationReadsDirectoryName,
            `${parsed.data}${BranchCoordinationReadFileExtension}`,
          ),
        }
      : {
          error: this.failure(
            BranchCoordinationFailureReason.InvalidSessionId,
            parsed.error,
            sessionId,
          ),
        };
  }

  private storedText(file: string): null | string {
    if (!existsSync(file)) {
      return null;
    }

    try {
      return readText(file);
    } catch (error) {
      /* eslint-disable-next-line no-console -- no structured logger reaches the tooling models. */
      console.warn(`The branch coordination file at ${file} could not be read.`, error);
      return null;
    }
  }

  public static at(options: BranchCoordinationAtOptions): BranchCoordination {
    return new BranchCoordination(options);
  }

  /**
   * Lists the branches that have coordination files under a primary checkout.
   */
  public static branchesAt(primaryCheckoutRoot: string): readonly string[] {
    const directory = join(
      primaryCheckoutRoot,
      Paths.store.data.path,
      BranchCoordinationDirectoryName,
    );
    return existsSync(directory)
      ? readdirSync(directory, { withFileTypes: true })
          .filter(entry => entry.isDirectory())
          .map(entry => decodeURIComponent(entry.name))
      : [];
  }

  /**
   * Constructs the coordination of a branch for reads alone, which takes no clock.
   */
  public static readingAt({
    branch,
    primaryCheckoutRoot,
  }: Omit<BranchCoordinationAtOptions, 'now'>): BranchCoordination {
    return new BranchCoordination({
      branch,
      now: () => {
        throw new Error(`a read-only coordination of ${branch} cannot record an event`);
      },
      primaryCheckoutRoot,
    });
  }

  /**
   * Reads the time of the latest checkpoint request recorded for the branch since its last forced
   * push, or null where there is none.
   */
  public checkpointRequestedAt(): null | string {
    const events = this.events();
    const lastForced = events.findLastIndex(
      event => event.kind === BranchCoordinationEventKind.Pushed && event.forced,
    );
    return (
      events
        .slice(lastForced + 1)
        .filter(event => event.kind === BranchCoordinationEventKind.CheckpointRequested)
        .at(-1)?.at ?? null
    );
  }

  /**
   * Lists the events recorded for the branch, oldest first, leaving out any line that is no event.
   */
  public events(): readonly BranchCoordinationEvent[] {
    const text = this.storedText(this.eventsFile);
    return text === null ? [] : text.split('\n').flatMap(line => this.eventOf(line));
  }

  /**
   * Records the position in the branch's events that a session has read up to, and returns the
   * position stored.
   *
   * The stored position is the greater of the old and the new one, because two sessions or a retry
   * must never move a session's position backward, which would replay events.
   */
  public markRead(
    sessionId: string,
    position: number,
  ): Result<number, BranchCoordinationFailedError> {
    const file = this.readsFileOf(sessionId);
    if (file.error !== undefined) {
      return file;
    }
    const requested = BranchCoordinationReadPositionSchema.safeParse({ position });
    if (!requested.success) {
      return {
        error: this.failure(
          BranchCoordinationFailureReason.InvalidPosition,
          requested.error,
          sessionId,
        ),
      };
    }
    const next = Math.max(this.positionOf(file.data), requested.data.position);
    const temporaryPath = `${file.data}.${randomUUID()}.tmp`;

    try {
      mkdirSync(dirname(file.data), { recursive: true });
      writeFileSync(temporaryPath, `${JSON.stringify({ position: next })}\n`);
      renameSync(temporaryPath, file.data);
    } catch (error) {
      return {
        error: this.failure(BranchCoordinationFailureReason.Unwritable, error, sessionId),
      };
    } finally {
      if (existsSync(temporaryPath)) {
        rmSync(temporaryPath);
      }
    }
    return { data: next };
  }

  public ownerOf(liveSessionIds: ReadonlySet<string>): null | string {
    const holders = new Set<string>();

    for (const event of this.events()) {
      switch (event.kind) {
        case BranchCoordinationEventKind.CheckpointRequested:
        case BranchCoordinationEventKind.Pushed:
        case BranchCoordinationEventKind.Rescued:
          break;
        case BranchCoordinationEventKind.Owned:
          holders.delete(event.sessionId);
          holders.add(event.sessionId);
          break;
        case BranchCoordinationEventKind.Released:
          holders.delete(event.sessionId);
          break;
      }
    }
    return [...holders].filter(sessionId => liveSessionIds.has(sessionId)).at(-1) ?? null;
  }

  /**
   * Appends an event to the branch's events, stamped with the current time.
   *
   * Each append begins with a newline, because appends from several sessions can tear a line, and a
   * torn line must not corrupt the next event.
   */
  public record(
    event: BranchCoordinationEventInput,
  ): Result<BranchCoordinationEvent, BranchCoordinationFailedError> {
    const stored = BranchCoordinationEventSchema.safeParse({
      ...event,
      at: this.#now().toUTC().toISO(),
    });
    if (!stored.success) {
      return {
        error: this.failure(
          BranchCoordinationFailureReason.InvalidEvent,
          stored.error,
          event.sessionId,
        ),
      };
    }

    try {
      mkdirSync(this.directory, { recursive: true });
      appendFileSync(this.eventsFile, `\n${JSON.stringify(stored.data)}\n`);
    } catch (error) {
      return {
        error: this.failure(BranchCoordinationFailureReason.Unwritable, error, event.sessionId),
      };
    }
    return { data: stored.data };
  }

  /**
   * Lists the events a session has not read, with the position that marks them read.
   */
  public unreadFor(
    sessionId: string,
  ): Result<UnreadBranchCoordinationEvents, BranchCoordinationFailedError> {
    const file = this.readsFileOf(sessionId);
    if (file.error !== undefined) {
      return file;
    }
    const events = this.events();
    return { data: { events: events.slice(this.positionOf(file.data)), position: events.length } };
  }
}

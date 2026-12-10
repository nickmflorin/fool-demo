import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { BulkEditSetting } from '../../config/bulk-edit.mts';

import {
  BulkEditMarkerLifetimeHours,
  BulkEditMode,
  BulkEditStateDir,
} from '../../config/bulk-edit.mts';

const MillisecondsPerHour = 3_600_000;

const SessionIdPattern = /"session_id"\s*:\s*"([^"\\]*)"/;

const UnsafeFileNameCharacters = /[^A-Za-z0-9._-]/g;

/**
 * Defines where a {@link BulkEditMarker} keeps its file.
 */
export interface BulkEditMarkerOptions {
  /**
   * The checkout root, already passed through `realpath`, whose encoded form names the marker file.
   */
  readonly root: string;
  /**
   * The directory the marker is kept in, or undefined for the fallback in {@link BulkEditStateDir}.
   */
  readonly stateDir: string | undefined;
}

/**
 * Defines what {@link BulkEditMarker.state} resolves a checkout's mode against.
 */
export interface BulkEditStateQuery {
  /**
   * The environment whose mode applies where no marker exists.
   */
  readonly env: Readonly<Record<string, string | undefined>>;
  /**
   * The instant a marker's age is measured at, in epoch milliseconds.
   *
   * @default Date.now()
   */
  readonly now?: number;
}

/**
 * Defines what {@link BulkEditMarker.noteFirstSkip} decides its note from.
 */
export interface BulkEditSkipNoteQuery {
  /**
   * The hook's raw payload, whose session id keeps the note to once per session.
   */
  readonly payload: string;
  readonly state: BulkEditState;
}

/**
 * Defines a checkout's bulk edit mode together with where it came from.
 */
export type BulkEditState =
  | { readonly mode: string; readonly origin: 'marker' }
  | { readonly mode: string | undefined; readonly origin: 'environment' }
  | { readonly mode: typeof BulkEditMode.fallback; readonly origin: 'expired' }
  | { readonly mode?: never; readonly origin: 'unreadable' };

type BulkEditMarkerRead =
  | { readonly content: string; readonly modifiedMs: number; readonly status: 'present' }
  | { readonly content?: never; readonly modifiedMs?: never; readonly status: 'absent' }
  | { readonly content?: never; readonly modifiedMs?: never; readonly status: 'unreadable' };

/**
 * Owns the marker that sets one checkout's bulk edit mode.
 *
 * The marker is per checkout rather than per session: a command a session runs cannot learn the
 * session's id, and the `env` map of the settings file is machine-wide.
 */
export class BulkEditMarker {
  public readonly path: string;

  constructor({ root, stateDir }: BulkEditMarkerOptions) {
    this.path = join(stateDir ?? BulkEditStateDir.fallback, encodeURIComponent(root));
  }

  private notedPathOf(payload: string): string {
    const session = (SessionIdPattern.exec(payload)?.at(1) ?? 'nosession').replaceAll(
      UnsafeFileNameCharacters,
      '_',
    );
    const segment = session === '' || session === '.' || session === '..' ? '_' : session;
    return `${this.path}.noted-${segment}`;
  }

  private read(): BulkEditMarkerRead {
    try {
      const stats = statSync(this.path, { throwIfNoEntry: false });
      return stats === undefined
        ? { status: 'absent' }
        : {
            content: readFileSync(this.path, 'utf8').trim(),
            modifiedMs: stats.mtimeMs,
            status: 'present',
          };
    } catch (error) {
      /* eslint-disable-next-line no-console -- the dispatcher imports only built-ins, so no
         logger. */
      console.warn(`The bulk edit marker at ${this.path} could not be read.`, error);
      return { status: 'unreadable' };
    }
  }

  /**
   * Renders the checkout's mode and what set it as text a person reads.
   */
  public describe(query: BulkEditStateQuery): string {
    const state = this.state(query);
    const mode =
      state.mode === 'code' || state.mode === 'prose' ? state.mode : BulkEditMode.fallback;
    const marker = `the marker at ${this.path}`;
    switch (state.origin) {
      case 'environment':
        return state.mode === undefined
          ? `${mode} (no marker, and ${BulkEditMode.variable} is unset)`
          : `${mode} (no marker, so ${BulkEditMode.variable}=${state.mode} applies)`;
      case 'expired':
        return `${mode} (${marker} is older than ${BulkEditMarkerLifetimeHours} hours)`;
      case 'marker':
        return `${mode} (${marker} holds ${state.mode})`;
      case 'unreadable':
        return `${mode} (${marker} could not be read)`;
    }
  }

  /**
   * Builds the notice that a marker holding `code` or `prose` is still in force, or null where no
   * such marker is.
   */
  public liveNotice(now = Date.now()): null | string {
    const marker = this.read();
    if (marker.status !== 'present' || (marker.content !== 'code' && marker.content !== 'prose')) {
      return null;
    }
    const ageHours = (now - marker.modifiedMs) / MillisecondsPerHour;
    const hoursLeft = BulkEditMarkerLifetimeHours - ageHours;
    return hoursLeft <= 0
      ? null
      : `Bulk edit mode ${marker.content} is on for this checkout: the marker at ${this.path} ` +
          `was written ${ageHours.toFixed(1)} hours ago and holds for ${hoursLeft.toFixed(1)} ` +
          'more, and the hooks that mode skips do not run until then. A sweep that crashed ' +
          'leaves it on;`yarn workspace @tooling/agents bulk-edit off` ends it.';
  }

  /**
   * Returns the note that bulk edit mode is skipping hooks and records the session as noted, or
   * returns null where the session was noted already or the state's mode skips nothing.
   */
  public noteFirstSkip({ payload, state }: BulkEditSkipNoteQuery): null | string {
    if (state.mode !== 'code' && state.mode !== 'prose') {
      return null;
    }
    const notedPath = this.notedPathOf(payload);
    const note =
      `bulk edit mode ${state.mode} is skipping hooks in this checkout, set by ` +
      `${state.origin === 'marker' ? `the marker at ${this.path}` : BulkEditMode.variable}; ` +
      '`bulk-edit off` ends it.';
    if (existsSync(notedPath)) {
      return null;
    }
    try {
      mkdirSync(dirname(notedPath), { recursive: true });
      writeFileSync(notedPath, '');
    } catch (error) {
      /* eslint-disable-next-line no-console -- the dispatcher imports only built-ins, so no
         logger. */
      console.warn(`The bulk edit note state at ${notedPath} could not be written.`, error);
    }
    return note;
  }

  /**
   * Removes the marker, which returns the checkout to the environment's mode.
   */
  public reset(): void {
    rmSync(this.path, { force: true });
  }

  /**
   * Writes the setting to the marker, which restarts the lifetime of a mode other than `off`.
   */
  public set(setting: BulkEditSetting): void {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, setting);
  }

  /**
   * Resolves the checkout's mode and its origin: the marker's content while it is in force, `off`
   * once it has expired, no mode where it cannot be read, and the environment's mode where none
   * exists.
   */
  public state({ env, now = Date.now() }: BulkEditStateQuery): BulkEditState {
    const marker = this.read();
    switch (marker.status) {
      case 'absent':
        return { mode: env[BulkEditMode.variable], origin: 'environment' };
      case 'present':
        return marker.content !== BulkEditMode.fallback &&
          now - marker.modifiedMs > BulkEditMarkerLifetimeHours * MillisecondsPerHour
          ? { mode: BulkEditMode.fallback, origin: 'expired' }
          : { mode: marker.content, origin: 'marker' };
      case 'unreadable':
        return { origin: 'unreadable' };
    }
  }
}

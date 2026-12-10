import type { Result } from '@tooling/lib/errors';
import type { CommandResult } from '@tooling/lib/processes';

import type { BackgroundSessionOptions } from './types.mts';
import type { LiveSessionsUnreadableError } from '../sessions/errors.mts';

import {
  BackgroundSessionCloseFailure,
  BackgroundSessionCommand,
  BackgroundSessionExecutable,
  UnpushedCommitsRefusalPattern,
} from './constants.mts';
import { BackgroundSessionCloseError } from './errors.mts';

/**
 * Closes a Claude Code background session, found by its name, by stopping it and removing it.
 */
export class BackgroundSession {
  readonly #options: BackgroundSessionOptions;

  private constructor(options: BackgroundSessionOptions) {
    this.#options = options;
  }

  public get name(): string {
    return this.#options.name;
  }

  static #outputOf({ stderr, stdout }: CommandResult): string {
    return [stdout.trim(), stderr.trim()].filter(text => text !== '').join('\n');
  }

  #removed({
    id,
    report,
  }: {
    readonly id: string;
    readonly report: string;
  }): Result<string, BackgroundSessionCloseError> {
    const removal = this.#run(BackgroundSessionCommand.Remove, id);
    if (removal.status === 0) {
      return { data: `${this.#options.name}: ${report}` };
    }
    const output = BackgroundSession.#outputOf(removal);
    return {
      error: new BackgroundSessionCloseError({
        failure: UnpushedCommitsRefusalPattern.test(output)
          ? BackgroundSessionCloseFailure.UnpushedCommits
          : BackgroundSessionCloseFailure.RemoveFailed,
        name: this.#options.name,
        output,
      }),
    };
  }

  #run(command: BackgroundSessionCommand, id: string): CommandResult {
    return this.#options.runner.run([BackgroundSessionExecutable, command, id], {
      cwd: this.#options.cwd,
    });
  }

  #stoppedAndRemoved(id: string): Result<string, BackgroundSessionCloseError> {
    const stop = this.#run(BackgroundSessionCommand.Stop, id);
    if (stop.status !== 0) {
      return {
        error: new BackgroundSessionCloseError({
          failure: BackgroundSessionCloseFailure.StopFailed,
          name: this.#options.name,
          output: BackgroundSession.#outputOf(stop),
        }),
      };
    }
    return this.#removed({ id, report: 'stopped and removed' });
  }

  public static named(options: BackgroundSessionOptions): BackgroundSession {
    return new BackgroundSession(options);
  }

  /**
   * Stops the named session where it is running and removes it, returning the line that reports
   * what was done, or the error that stopped either step or the read of the session listing.
   *
   * Claude Code's full session listing can carry an exited session under the same name as a
   * running one, so the running session is the one closed wherever there is one.
   */
  public close(): Result<string, BackgroundSessionCloseError | LiveSessionsUnreadableError> {
    const live = this.#options.readLiveSessions();
    if (live.error !== undefined) {
      return { error: live.error };
    }
    const liveId = live.data.backgroundIdNamed(this.#options.name);
    if (liveId !== null) {
      return this.#stoppedAndRemoved(liveId);
    }
    const every = this.#options.readAllSessions();
    if (every.error !== undefined) {
      return { error: every.error };
    }
    const exitedId = every.data.backgroundIdNamed(this.#options.name);
    if (exitedId === null) {
      return {
        error: new BackgroundSessionCloseError({
          failure: BackgroundSessionCloseFailure.NotFound,
          name: this.#options.name,
        }),
      };
    }
    return this.#removed({ id: exitedId, report: 'removed' });
  }
}

import type { Result } from '@tooling/lib/errors';
import type { Argv, CommandResult, RunCommandOptions } from '@tooling/lib/processes';

import type { LiveSessionsUnreadableError } from '../sessions/errors.mts';
import type { LiveSessions } from '../sessions/live-sessions.mts';

/**
 * Defines the process runner a {@link BackgroundSession} runs the `claude` CLI through.
 */
export interface IBackgroundSessionRunner {
  /**
   * Runs a command to completion and returns what it printed and its exit status.
   */
  run(argv: Argv, options: RunCommandOptions): CommandResult;
}

/**
 * Defines a read of the Claude Code session listing.
 */
export type BackgroundSessionListingRead = () => Result<LiveSessions, LiveSessionsUnreadableError>;

/**
 * Defines what a {@link BackgroundSession} is named with.
 */
export interface BackgroundSessionOptions {
  /**
   * The directory the `claude` commands run in.
   */
  readonly cwd: string;
  /**
   * The name the background session was given.
   */
  readonly name: string;
  /**
   * The read of every session the agents list holds, the completed ones included.
   */
  readonly readAllSessions: BackgroundSessionListingRead;
  /**
   * The read of the sessions that are running.
   */
  readonly readLiveSessions: BackgroundSessionListingRead;
  readonly runner: IBackgroundSessionRunner;
}

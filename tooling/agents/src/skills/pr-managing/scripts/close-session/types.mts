import type {
  BackgroundSessionListingRead,
  IBackgroundSessionRunner,
} from '@tooling/monorepo/model';

/**
 * Defines the command line of the close-session command, as parsed.
 */
export interface CloseSessionArguments {
  /**
   * The name of the background session to close.
   */
  readonly name: string;
}

/**
 * Defines the session listing reads and the process runner the close-session command takes.
 */
export interface CloseSessionEnvironment {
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

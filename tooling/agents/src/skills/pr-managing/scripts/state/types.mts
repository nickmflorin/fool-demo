import type { Result } from '@tooling/lib/errors';
import type {
  IPullRequestStatesCheckoutGit,
  IPullRequestStatesGitHub,
  IPullRequestStatesSessions,
  LiveSessions,
  LiveSessionsUnreadableError,
} from '@tooling/monorepo/model';

import type { DateTime } from 'luxon';

/**
 * Defines the parsed command line of the state command.
 */
export interface PullRequestStateArguments {
  readonly json: boolean;
  readonly numbers: readonly number[];
  readonly session: string;
}

/**
 * Defines the process inputs the state command runs with.
 */
export interface PullRequestStateEnvironment {
  readonly git: IPullRequestStatesCheckoutGit;
  readonly github: IPullRequestStatesGitHub;
  readonly home: string;
  readonly now: DateTime<true>;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly sessions: IPullRequestStatesSessions;
}

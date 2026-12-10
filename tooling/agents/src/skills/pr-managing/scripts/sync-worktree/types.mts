import type { Output } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import type {
  IBranchWorktreeSyncGit,
  LiveSessions,
  LiveSessionsUnreadableError,
} from '@tooling/monorepo/model';

import type { DateTime } from 'luxon';

/**
 * Defines the parsed command line of the sync-worktree command.
 */
export interface SyncWorktreeArguments {
  readonly branch: string;
  readonly isDryRun: boolean;
  readonly previousHead: string | undefined;
  readonly session: string;
}

/**
 * Defines the process inputs the sync-worktree command runs with.
 */
export interface SyncWorktreeEnvironment {
  readonly git: IBranchWorktreeSyncGit;
  readonly home: string;
  readonly now: DateTime<true>;
  readonly output: Output;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
}

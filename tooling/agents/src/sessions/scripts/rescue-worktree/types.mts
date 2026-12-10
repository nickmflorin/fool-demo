import type { Output } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import type {
  BranchCoordination,
  IBranchSessionsGit,
  IBranchWorktreeSyncGit,
  LiveSessions,
  LiveSessionsUnreadableError,
  WorktreeRescue,
} from '@tooling/monorepo/model';

import type { RescueWorktreeCommandKind } from './constants.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the arguments of a rescue: the branch to rescue and the session asking.
 */
export interface RescueBranchArguments {
  readonly branch: string;
  readonly kind: typeof RescueWorktreeCommandKind.Rescue;
  readonly session: string;
}

/**
 * Defines the arguments of a listing: the one branch whose rescue refs are listed, or null for
 * every branch.
 */
export interface ListRescueRefsArguments {
  readonly branch: null | string;
  readonly kind: typeof RescueWorktreeCommandKind.List;
  readonly session?: never;
}

/**
 * Defines the arguments of whichever of the two commands the command line named.
 */
export type RescueWorktreeArguments = ListRescueRefsArguments | RescueBranchArguments;

/**
 * Defines what the rescue command reads and acts on outside itself.
 */
export interface RescueWorktreeEnvironment {
  /**
   * The coordination ledger of a branch, where a checkpoint request is recorded.
   */
  readonly coordinationOf: (branch: string) => Pick<BranchCoordination, 'record'>;
  readonly git: IBranchSessionsGit & Pick<IBranchWorktreeSyncGit, 'getWorktreesByBranch'>;
  readonly home: string;
  readonly now: DateTime<true>;
  readonly output: Output;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly rescue: Pick<WorktreeRescue, 'list' | 'pushUnpushed' | 'snapshot'>;
}

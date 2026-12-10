import type { Output } from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import type {
  BranchCoordination,
  IPullRequestRebaseGit,
  IPullRequestStatesCheckoutGit,
  IPullRequestStatesGitHub,
  IPullRequestStatesSessions,
  LiveSessions,
  LiveSessionsUnreadableError,
} from '@tooling/monorepo/model';
import type { IPrWorkflowSettings } from '@tooling/monorepo/model/pr-workflow';

import type { DateTime } from 'luxon';

/**
 * Defines a parsed replay command line.
 */
export interface ReplayArguments {
  /**
   * Whether the developer said yes to the rebase, which a replay waits for where the setting the
   * rebase is decided under, `afterPush.conflicts` or `afterPush.stacked.rebase`, is `ask`.
   */
  readonly isApproved: boolean;
  readonly isDryRun: boolean;
  /**
   * Whether the rebase is decided under `afterPush.stacked.rebase`, for a pull request whose base
   * branch was pushed, rather than under `afterPush.conflicts`.
   */
  readonly isStacked: boolean;
  readonly json: boolean;
  readonly number: number;
  /**
   * The commit the branch was cut from, where the base's history was rewritten since.
   */
  readonly oldBase: string | undefined;
  readonly session: string;
}

/**
 * Defines how a replayed branch is reported and recorded: the ledger the replay's forced push is
 * recorded on, and the session that made it.
 */
export interface ReplayedOptions {
  readonly coordination: Pick<BranchCoordination, 'record'>;
  readonly json: boolean;
  readonly output: Output;
  readonly session: string;
}

/**
 * Defines the coordination ledger and head branch a routed rebase records its checkpoint request
 * on, and the output it reports to.
 */
export interface RoutedOptions {
  readonly coordination: BranchCoordination;
  readonly headBranch: string;
  readonly output: Output;
}

/**
 * Defines what the replay script reads and acts on outside itself: git, GitHub, the live sessions,
 * the settings that decide the rebase and the output it reports to. Its checkpoint request, made
 * while a rewrite waits out the grace, is recorded on the branch coordination ledger under
 * {@link ReplayEnvironment.primaryCheckoutRoot}.
 */
export interface ReplayEnvironment {
  readonly git: IPullRequestRebaseGit & IPullRequestStatesCheckoutGit;
  readonly github: IPullRequestStatesGitHub;
  readonly home: string;
  readonly now: DateTime<true>;
  readonly output: Output;
  readonly primaryCheckoutRoot: string;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly root: string;
  readonly sessions: IPullRequestStatesSessions;
  readonly settings: Pick<IPrWorkflowSettings, 'conflictsPolicy' | 'stackedPolicyOf'>;
}

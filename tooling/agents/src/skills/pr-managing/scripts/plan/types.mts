import type { FileError, Result } from '@tooling/lib/errors';
import type {
  IPullRequestFootprintsGit,
  IPullRequestStatesCheckoutGit,
  IPullRequestStatesGitHub,
  IPullRequestStatesSessions,
  LiveSessions,
  LiveSessionsUnreadableError,
  LoadedReviewPresets,
  OperationPlanInputs,
  OperationPlanLimits,
  OperationRequest,
  OperationStackPair,
  ParallelReviewCorpusSelection,
  ParallelReviewReaderProgress,
} from '@tooling/monorepo/model';

import type { DateTime } from 'luxon';

/**
 * Defines the command line of the plan command, as parsed.
 */
export interface OperationPlanArguments {
  /**
   * The units already done.
   */
  readonly done: readonly OperationRequest[];
  /**
   * Whether the plan prints as JSON rather than text.
   */
  readonly json: boolean;
  /**
   * The parallel settings the run sets in place of the configured ones.
   */
  readonly limits: OperationPlanLimits;
  /**
   * The corpus plans the run names, or `null` where it names none.
   */
  readonly plans: null | ParallelReviewCorpusSelection;
  /**
   * The readers already running or done, each named as `<number>:<reader>`.
   */
  readonly progress: ParallelReviewReaderProgress;
  /**
   * The units to plan, in the order they start.
   */
  readonly requested: readonly OperationRequest[];
  /**
   * The pull requests of the reading units, requested first, or `null` where no unit reads.
   */
  readonly reviewPullRequests: null | readonly [number, ...number[]];
  /**
   * Whether the review view of the plan prints in place of the whole plan.
   */
  readonly reviews: boolean;
  /**
   * The units already running, each named `<number>:<operation>[@<baseHead>]=<ISO time>` with the
   * time the unit started.
   */
  readonly running: RunningUnits;
  /**
   * The id of the calling session.
   */
  readonly session: string;
  /**
   * The pairs of a pull request and the pull request stacked on it.
   */
  readonly stacks: readonly OperationStackPair[];
  /**
   * The numbers of other authors' pull requests the developer took over.
   */
  readonly takeovers: readonly number[];
}

/**
 * Defines the keys the `--running` or `--done` values name, split into operation units and
 * readers.
 */
export interface OperationProgressEntries {
  readonly readers: readonly string[];
  readonly units: readonly OperationRequest[];
}

/**
 * Defines the units already running, each with the time it started.
 */
export type RunningUnits = OperationPlanInputs['running'];

/**
 * Defines the keys the `--running` values name, split into readers and running units.
 */
export interface RunningProgressEntries {
  readonly readers: readonly string[];
  readonly units: RunningUnits;
}

/**
 * Defines one `--plan` entry as parsed.
 */
export interface PlanEntry {
  readonly number: number;
  /**
   * The plan file the rule bundler wrote for the pull request.
   */
  readonly path: string;
}

/**
 * Defines the clients, readers and settings the plan command runs over.
 */
export interface OperationPlanEnvironment {
  readonly git: IPullRequestFootprintsGit & IPullRequestStatesCheckoutGit;
  readonly github: IPullRequestStatesGitHub;
  /**
   * The text of the harness's subagent cap, from `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, absent
   * where it imposes none. A value that is not a positive integer is ignored.
   */
  readonly harnessSubagentCap?: string;
  /**
   * The home directory that holds Claude Code's `.claude` directory.
   */
  readonly home: string;
  /**
   * The load of the review presets config.
   */
  readonly loadConfig: () => Promise<Result<LoadedReviewPresets, FileError>>;
  readonly now: DateTime<true>;
  readonly readLiveSessions: (home: string) => Result<LiveSessions, LiveSessionsUnreadableError>;
  readonly sessions: IPullRequestStatesSessions;
}

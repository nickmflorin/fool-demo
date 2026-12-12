import type { Result } from '@tooling/lib/errors';

import type { SeededIssue } from './seeded-issues.mts';
import type {
  Account,
  NewIssueOptions,
  NewLabelOptions,
  NewMilestoneOptions,
  RepositoryBranch,
  RepositoryComparison,
  RepositoryComparisonOptions,
  RepositoryCoordinates,
  RepositoryIssue,
  RepositoryMilestone,
  RepositoryNumberOptions,
  RepositoryPullRequest,
  RepositoryRef,
  RepositoryRefOptions,
  RepositoryRefWriteOptions,
  RepositoryWorkflow,
  RepositoryWorkflowRun,
} from '../clients/repository-content.mts';

export type StepState = 'done' | 'failed' | 'skipped' | 'started';

export interface StepLine {
  readonly detail?: string;
  readonly id: string;
  readonly kind: 'step';
  readonly label: string;
  readonly state: StepState;
}

export interface StatusLine {
  readonly base: string;
  readonly branches: number;
  readonly ci: { readonly lastConclusion: null | string; readonly workflowRegistered: boolean };
  readonly issues: { readonly closed: number; readonly open: number };
  readonly kind: 'status';
  readonly mainAheadOfBase: number;
  readonly peer: {
    readonly collaborator: boolean;
    readonly login: string;
    readonly tokenPresent: boolean;
  };
  readonly pullRequests: {
    readonly closed: number;
    readonly merged: number;
    readonly open: number;
  };
  readonly seeded: boolean;
}

export interface IssuesLine {
  readonly issues: readonly SeededIssue[];
  readonly kind: 'issues';
  readonly seeded: boolean;
}

export interface PlanLine {
  readonly closes: { readonly issues: readonly number[]; readonly pullRequests: readonly number[] };
  readonly deletesBranches: readonly string[];
  readonly discardsCommits: readonly { readonly sha: string; readonly subject: string }[];
  readonly kind: 'plan';
  /**
   * What stays because no run made it, or because it carries the keep label.
   */
  readonly leavesAlone: {
    readonly branches: readonly string[];
    readonly pullRequests: readonly number[];
  };
  /**
   * Where `main` moves from and to, or null where it is at the base already.
   */
  readonly movesMain: null | { readonly from: string; readonly to: string };
}

export interface DoneLine {
  readonly kind: 'done';
  readonly summary: string;
}

export interface FailedLine {
  readonly error: string;
  readonly fix?: string;
  readonly kind: 'failed';
}

/**
 * Defines one line of a scenario command's output, as the control contract fixes it.
 */
export type Line = DoneLine | FailedLine | IssuesLine | PlanLine | StatusLine | StepLine;

/**
 * Defines the GitHub operations the scenario needs, which `GitHubClient` implements and a spec
 * replaces.
 */
export interface IScenarioGitHub {
  closeIssue(options: RepositoryNumberOptions): Result<null, Error>;
  createIssue(options: NewIssueOptions): Result<number, Error>;
  createLabel(options: NewLabelOptions): Result<null, Error>;
  createMilestone(options: NewMilestoneOptions): Result<RepositoryMilestone, Error>;
  createRef(options: RepositoryRefWriteOptions): Result<null, Error>;
  deleteRef(options: RepositoryRefOptions): Result<null, Error>;
  forceRef(options: RepositoryRefWriteOptions): Result<null, Error>;
  readAccount(login: string): Result<Account, Error>;
  readBranches(options: RepositoryCoordinates): Result<readonly RepositoryBranch[], Error>;
  readCollaborators(options: RepositoryCoordinates): Result<readonly string[], Error>;
  readComparison(options: RepositoryComparisonOptions): Result<RepositoryComparison, Error>;
  readIssuesAndPullRequests(
    options: RepositoryCoordinates,
  ): Result<readonly RepositoryIssue[], Error>;
  readLabels(options: RepositoryCoordinates): Result<readonly string[], Error>;
  readMatchingRefs(options: RepositoryRefOptions): Result<readonly RepositoryRef[], Error>;
  readMilestones(options: RepositoryCoordinates): Result<readonly RepositoryMilestone[], Error>;
  readPullRequests(options: RepositoryCoordinates): Result<readonly RepositoryPullRequest[], Error>;
  readTokenScopes(): Result<null | readonly string[], Error>;
  readViewer(): Result<Account, Error>;
  readWorkflowRuns(options: RepositoryCoordinates): Result<readonly RepositoryWorkflowRun[], Error>;
  readWorkflows(options: RepositoryCoordinates): Result<readonly RepositoryWorkflow[], Error>;
}

/**
 * Defines the git operations the scenario needs, which `GitClient` implements and a spec replaces.
 */
export interface IScenarioGit {
  getWorktreesByBranch(): Map<string, string>;
  removeWorktreeForcibly(path: string): Result<true, Error>;
}

/**
 * Defines the teammate's access: the client that acts as the teammate, or the reason the teammate's
 * steps are skipped.
 */
export type PeerAccess = { readonly github: IScenarioGitHub } | { readonly skipReason: string };

export interface ScenarioOptions {
  /**
   * The absolute path of the checkout the command runs in, whose worktree a reset never removes.
   */
  readonly checkoutRoot: string;
  /**
   * The id of a step to fail in place of running it, for a rehearsal on the simulated GitHub.
   */
  readonly failAt?: string;
  readonly git: IScenarioGit;
  readonly github: IScenarioGitHub;
  /**
   * Whether the caller asked the command to stop, read before each step.
   */
  readonly isStopped?: () => boolean;
  /**
   * The absolute path of the main checkout, which holds the lock file and the local run state.
   */
  readonly mainCheckoutRoot: string;
  readonly now: () => Date;
  readonly peer: PeerAccess;
  readonly report: (line: Line) => void;
  readonly repository: RepositoryCoordinates;
  /**
   * Whether the teammate's token file holds a token, whoever it turns out to belong to.
   */
  readonly tokenPresent: boolean;
}

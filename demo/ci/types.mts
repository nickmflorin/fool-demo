export type StatusState = 'error' | 'failure' | 'pending' | 'success';

export type StepState = 'failed' | 'passed' | 'skipped' | 'started';

export type JobState = 'cancelled' | 'failed' | 'passed' | 'queued' | 'started';

export type Outcome = 'fail' | 'pass';

export type Pace = 'instant' | number;

export interface WorkflowStep {
  readonly name: string;
  readonly run: null | string;
}

export interface WorkflowJob {
  readonly id: string;
  readonly name: string;
  readonly needs: readonly string[];
  readonly steps: readonly WorkflowStep[];
}

export interface Workflow {
  readonly baseBranches: readonly string[];
  readonly jobs: readonly WorkflowJob[];
  readonly workspaces: readonly string[];
}

export interface OpenPullRequest {
  readonly author: string;
  readonly baseRef: string;
  readonly headRef: string;
  readonly headSha: string;
  readonly isCrossRepository: boolean;
  readonly isDraft: boolean;
  readonly number: number;
}

export type Failure =
  | {
      readonly expected: null | string;
      readonly file: string;
      readonly kind: 'test';
      readonly message: string;
      readonly name: string;
      readonly received: null | string;
    }
  | { readonly file: string; readonly kind: 'format' }
  | {
      readonly file: string;
      readonly kind: 'lint';
      readonly line: number;
      readonly message: string;
      readonly rule: null | string;
    }
  | {
      readonly file: string;
      readonly kind: 'spelling';
      readonly line: number;
      readonly word: string;
    }
  | {
      readonly file: string;
      readonly kind: 'type';
      readonly line: number;
      readonly message: string;
    }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'forced'; readonly message: string };

export interface StepResult {
  readonly failures: readonly Failure[];
  readonly output: readonly string[];
  readonly passed: boolean;
}

export interface ProductWorkspace {
  readonly dependencies: readonly string[];
  readonly directory: string;
  readonly name: string;
}

export interface Override {
  readonly outcome: Outcome;
  readonly reason: null | string;
  readonly setAt: string;
}

export interface RunRecord {
  readonly attempt: number;
  readonly description: string;
  readonly endedAt: null | string;
  readonly headSha: string;
  readonly pullRequest: number;
  readonly startedAt: string;
  readonly state: StatusState;
}

/**
 * Describes a failing check CI planted: the commit that carries it and where its defect sits.
 */
export interface PlantedFailure {
  readonly commit: string;
  readonly defect: string;
  readonly file: string;
  readonly line: number;
}

export interface CiState {
  readonly overrides: Readonly<Record<string, Override>>;
  readonly pace: Pace;
  /**
   * The failing checks CI planted, by pull request number.
   */
  readonly planted: Readonly<Record<string, PlantedFailure>>;
  readonly runs: Readonly<Record<string, RunRecord>>;
}

export type CiEvent =
  | {
      readonly agentId: null;
      readonly check: 'ci';
      readonly detail: string;
      readonly kind: 'check.run';
      readonly pullRequest: number;
      readonly state: 'failed' | 'passed' | 'started';
    }
  | {
      readonly at: string;
      readonly attempt: number;
      readonly durationMs: null | number;
      readonly failures: readonly Failure[];
      readonly index: number;
      readonly job: string;
      readonly kind: 'ci.step';
      readonly output: readonly string[];
      readonly pullRequest: number;
      readonly runId: string;
      readonly sha: string;
      readonly state: StepState;
      readonly step: string;
    }
  | {
      readonly at: string;
      readonly attempt: number;
      readonly durationMs: null | number;
      readonly job: string;
      readonly kind: 'ci.job';
      readonly needs: readonly string[];
      readonly pullRequest: number;
      readonly runId: string;
      readonly sha: string;
      readonly state: JobState;
    }
  | {
      readonly at: string;
      readonly attempt: number;
      readonly jobs: readonly {
        readonly id: string;
        readonly name: string;
        readonly needs: readonly string[];
        readonly steps: readonly string[];
      }[];
      readonly kind: 'ci.run';
      readonly pullRequest: number;
      readonly runId: string;
      readonly sha: string;
      readonly state: 'cancelled' | 'failed' | 'passed' | 'started';
      readonly workspaces: readonly string[];
    };

export interface ShellResult {
  readonly code: number;
  readonly stderr: string;
  readonly stdout: string;
}

export interface ShellOptions {
  readonly cwd: string;
  readonly signal?: AbortSignal;
}

export interface IShell {
  run(command: string, args: readonly string[], options: ShellOptions): Promise<ShellResult>;
}

export interface ICiGitHub {
  listOpenPullRequests(): Promise<readonly OpenPullRequest[]>;
  pullRequest(number: number): Promise<OpenPullRequest>;
  setStatus(options: {
    readonly context: string;
    readonly description: string;
    readonly sha: string;
    readonly state: StatusState;
    readonly targetUrl: null | string;
  }): Promise<void>;
  viewer(): Promise<string>;
}

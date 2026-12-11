import type { RunEnvironment, RunOutcome } from './runner.mts';
import type { OpenPullRequest, Pace, RunRecord, Workflow } from './types.mts';

import { SimulatedRun } from './runner.mts';
import { isJudged } from './workflow.mts';

export interface RunDecision {
  readonly cancel: readonly number[];
  readonly start: readonly OpenPullRequest[];
}

export const decideRuns = ({
  open,
  recorded,
  running,
  workflow,
}: {
  readonly open: readonly OpenPullRequest[];
  readonly recorded: Readonly<Record<string, RunRecord>>;
  readonly running: ReadonlyMap<number, string>;
  readonly workflow: Pick<Workflow, 'baseBranches'>;
}): RunDecision => {
  const judged = open.filter(pullRequest => isJudged(pullRequest, workflow));
  const start = judged.filter(
    ({ headSha, number }) => {
      const last = recorded[String(number)];
      const isDone = last?.headSha === headSha && last.state !== 'error';
      return running.get(number) !== headSha && !isDone;
    },
  );
  const judgedHeads = new Map(judged.map(({ headSha, number }) => [number, headSha]));
  const cancel = [...running.entries()]
    .filter(([number, sha]) => judgedHeads.get(number) !== sha)
    .map(([number]) => number);
  return { cancel, start };
};

export const nextAttempt = (recorded: RunRecord | null, headSha: string): number =>
  recorded?.headSha === headSha ? recorded.attempt + 1 : 1;

interface ActiveRun {
  readonly controller: AbortController;
  readonly done: Promise<RunOutcome>;
  readonly sha: string;
}

export interface WatchOptions {
  readonly intervalSeconds: number;
  readonly log: (line: string) => void;
  readonly readWorkflow: () => Workflow;
  readonly signal: AbortSignal;
}

export class CiWatcher {
  private readonly active = new Map<number, ActiveRun>();

  private readonly environment: RunEnvironment;
  private readonly options: WatchOptions;

  private constructor(environment: RunEnvironment, options: WatchOptions) {
    this.environment = environment;
    this.options = options;
  }

  public static of(environment: RunEnvironment, options: WatchOptions): CiWatcher {
    return new CiWatcher(environment, options);
  }

  public async run(): Promise<void> {
    const { intervalSeconds, log, signal } = this.options;
    log(`watching open pull requests every ${intervalSeconds}s`);
    while (!signal.aborted) {
      try {
        await this.poll();
      } catch (error) {
        log(`poll failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      try {
        await this.environment.sleep(intervalSeconds * 1000, signal);
      } catch {
        break;
      }
    }
    for (const run of this.active.values()) {
      run.controller.abort('the simulated CI stopped');
    }
    await Promise.allSettled([...this.active.values()].map(({ done }) => done));
  }

  public async poll(): Promise<void> {
    const open = await this.environment.github.listOpenPullRequests();
    const state = this.environment.state.read();
    const running = new Map([...this.active.entries()].map(([number, run]) => [number, run.sha]));
    const decision = decideRuns({ open, recorded: state.runs, running, workflow: this.options.readWorkflow() });
    const openNumbers = new Set(open.map(({ number }) => number));
    for (const number of decision.cancel) {
      this.options.log(`#${number}: cancelling the run on ${this.active.get(number)?.sha.slice(0, 7) ?? '?'}`);
      this.active
        .get(number)
        ?.controller.abort(openNumbers.has(number) ? 'a newer push superseded this run' : 'the pull request is no longer one CI judges');
    }
    for (const pullRequest of decision.start) {
      this.start(pullRequest, state.pace);
    }
  }

  private start(pullRequest: OpenPullRequest, pace: Pace): void {
    const controller = new AbortController();
    const attempt = nextAttempt(this.environment.state.lastRun(pullRequest.number), pullRequest.headSha);
    const { log } = this.options;
    log(`#${pullRequest.number}: running CI on ${pullRequest.headSha.slice(0, 7)} (attempt ${attempt})`);
    const done = SimulatedRun.of(this.environment, { attempt, pace, pullRequest, signal: controller.signal })
      .execute()
      .then(
        outcome => {
          log(`#${pullRequest.number}: ${outcomeLine(outcome)}`);
          return outcome;
        },
        (error: unknown): RunOutcome => {
          log(`#${pullRequest.number}: run failed: ${error instanceof Error ? error.message : String(error)}`);
          return { kind: 'skipped', reason: 'the run failed' };
        },
      )
      .finally(() => {
        if (this.active.get(pullRequest.number)?.controller === controller) {
          this.active.delete(pullRequest.number);
        }
      });
    this.active.set(pullRequest.number, { controller, done, sha: pullRequest.headSha });
  }
}

export const outcomeLine = (outcome: RunOutcome): string => {
  switch (outcome.kind) {
    case 'cancelled':
      return 'cancelled';
    case 'finished':
      return `${outcome.passed ? 'passed' : 'failed'}: ${outcome.description}`;
    case 'skipped':
      return `skipped: ${outcome.reason}`;
  }
};

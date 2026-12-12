import type { RunEnvironment, RunOutcome } from './runner.mts';
import type { OpenPullRequest, Pace, PlantedFailure, RunRecord, Workflow } from './types.mts';

import { isPlantable } from './planted-failure.mts';
import { SimulatedRun } from './runner.mts';
import { isJudged } from './workflow.mts';

export interface RunDecision {
  readonly cancel: readonly number[];
  readonly start: readonly OpenPullRequest[];
}

const needsRun = (last: RunRecord | undefined, headSha: string): boolean => {
  if (last?.headSha !== headSha) {
    return true;
  }
  switch (last.state) {
    case 'error': {
      return true;
    }
    case 'failure':
    case 'pending':
    case 'success': {
      return false;
    }
  }
};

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
  const records = new Map(Object.entries(recorded));
  const judged = open.filter(pullRequest => isJudged(pullRequest, workflow));
  const start = judged.filter(
    ({ headSha, number }) =>
      running.get(number) !== headSha && needsRun(records.get(String(number)), headSha),
  );
  const judgedHeads = new Map(judged.map(({ headSha, number }) => [number, headSha]));
  const cancel = [...running.entries()]
    .filter(([number, sha]) => judgedHeads.get(number) !== sha)
    .map(([number]) => number);
  return { cancel, start };
};

export const nextAttempt = (recorded: null | RunRecord, headSha: string): number =>
  recorded?.headSha === headSha ? recorded.attempt + 1 : 1;

interface ActiveRun {
  readonly controller: AbortController;
  readonly done: Promise<RunOutcome>;
  readonly sha: string;
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export interface WatchOptions {
  /**
   * How many pull requests get a failing check planted on them before their first run.
   */
  readonly ciFailures: number;
  readonly intervalSeconds: number;
  readonly log: (line: string) => void;
  readonly plant: (pullRequest: OpenPullRequest) => null | PlantedFailure;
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

  public async poll(): Promise<void> {
    const open = await this.environment.github.listOpenPullRequests();
    const state = this.environment.state.read();
    const running = new Map([...this.active.entries()].map(([number, run]) => [number, run.sha]));
    const decision = decideRuns({
      open,
      recorded: state.runs,
      running,
      workflow: this.options.readWorkflow(),
    });
    const openNumbers = new Set(open.map(({ number }) => number));
    for (const number of decision.cancel) {
      this.options.log(
        `#${number}: cancelling the run on ${this.active.get(number)?.sha.slice(0, 7) ?? '?'}`,
      );
      this.active
        .get(number)
        ?.controller.abort(
          openNumbers.has(number)
            ? 'a newer push superseded this run'
            : 'the pull request is no longer one CI judges',
        );
    }
    for (const pullRequest of decision.start) {
      // The planted commit is the new head, which the next poll starts the run on.
      if (!(await this.plantsOn(pullRequest))) {
        this.start(pullRequest, state.pace);
      }
    }
  }

  public async run(): Promise<void> {
    const { intervalSeconds, log, signal } = this.options;
    log(`watching open pull requests every ${intervalSeconds}s`);
    while (!signal.aborted) {
      try {
        await this.poll();
      } catch (error) {
        log(`poll failed: ${messageOf(error)}`);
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

  private async plantsOn(pullRequest: OpenPullRequest): Promise<boolean> {
    const state = this.environment.state.read();
    if (
      Object.keys(state.planted).length >= this.options.ciFailures ||
      Object.hasOwn(state.runs, String(pullRequest.number))
    ) {
      return false;
    }
    try {
      if (!isPlantable(pullRequest, await this.environment.github.viewer())) {
        return false;
      }
      const failure = this.options.plant(pullRequest);
      if (failure === null) {
        this.options.log(`#${pullRequest.number}: no changed file takes a planted failure`);
        return false;
      }
      this.environment.state.recordPlanted(pullRequest.number, failure);
      this.options.log(plantedLine(pullRequest.number, failure));
      return true;
    } catch (error) {
      this.options.log(`#${pullRequest.number}: planting a failure failed: ${messageOf(error)}`);
      return false;
    }
  }

  private start(pullRequest: OpenPullRequest, pace: Pace): void {
    const controller = new AbortController();
    const attempt = nextAttempt(
      this.environment.state.lastRun(pullRequest.number),
      pullRequest.headSha,
    );
    const { log } = this.options;
    log(
      `#${pullRequest.number}: running CI on ${pullRequest.headSha.slice(0, 7)} ` +
        `(attempt ${attempt})`,
    );
    const done = SimulatedRun.of(this.environment, {
      attempt,
      pace,
      pullRequest,
      signal: controller.signal,
    })
      .execute()
      .then(
        outcome => {
          log(`#${pullRequest.number}: ${outcomeLine(outcome)}`);
          return outcome;
        },
        (error: unknown): RunOutcome => {
          log(`#${pullRequest.number}: run failed: ${messageOf(error)}`);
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

export const plantedLine = (
  number: number,
  { commit, defect, file, line }: PlantedFailure,
): string =>
  `#${number}: planted ${defect} in ${file}:${line} as ${commit.slice(0, 7)} ` +
  '(simulated CI failure)';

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

import type { RunEnvironment } from '../runner.mts';
import type { CiStateFile } from '../state.mts';
import type { CiEvent, OpenPullRequest, Pace, PlantedFailure, Workflow } from '../types.mts';

import { describeStatus } from '../outputs.mts';
import { paceLabel, parsePace } from '../pace.mts';
import { isPlantable } from '../planted-failure.mts';
import { SimulatedRun } from '../runner.mts';
import { CiWatcher, nextAttempt, outcomeLine, plantedLine } from '../watch.mts';

export const Usage = `Usage: yarn workspace @larder/demo ci <command> [options]

Commands:
  watch [--interval <seconds>] [--pace <seconds|instant>]
                                         poll open pull requests and run each new head once
  run <pull request> [--pace <seconds|instant>]
                                         run CI on the pull request's head now
  fail <pull request> --reason <text>    force the next run of the pull request to fail
  pass <pull request> [--reason <text>]  force the next run of the pull request to pass
  plant <pull request>                   commit a defect only CI catches to its branch
  clear <pull request>                   drop a pending override
  pace <seconds|instant>                 set the default pace
  status                                 print the pace, the overrides, the planted failures and
                                         the last run of each pull request

Every command takes --json, which prints JSON Lines on standard output.`;

export interface CiCommandEnvironment {
  readonly buildRunEnvironment: (emit: (event: CiEvent) => void) => RunEnvironment;
  readonly ciFailures: number;
  readonly now: () => Date;
  readonly plant: (pullRequest: OpenPullRequest) => null | PlantedFailure;
  readonly readWorkflow: () => Workflow;
  readonly signal: AbortSignal;
  readonly state: CiStateFile;
  readonly writeError: (text: string) => void;
  readonly writeOutput: (text: string) => void;
}

export interface ParsedArguments {
  readonly command: string;
  readonly interval: number;
  readonly json: boolean;
  readonly pace: null | Pace;
  readonly positional: readonly string[];
  readonly reason: null | string;
}

const DefaultIntervalSeconds = 5;

const MinimumIntervalSeconds = 2;

export const parseArguments = (argv: readonly string[]): ParsedArguments | string => {
  const positional: string[] = [];
  let json = false;
  let interval = DefaultIntervalSeconds;
  let pace: null | Pace = null;
  let reason: null | string = null;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] ?? '';
    const value = (): string | undefined => {
      index += 1;
      return argv[index];
    };
    switch (argument) {
      case '--interval': {
        const seconds = Number(value());
        if (!Number.isFinite(seconds) || seconds < MinimumIntervalSeconds) {
          return `--interval takes a number of seconds, at least ${MinimumIntervalSeconds}`;
        }
        interval = seconds;
        break;
      }
      case '--json':
        json = true;
        break;
      case '--pace': {
        const parsed = parsePace(value() ?? '');
        if (parsed === null) {
          return '--pace takes a number of seconds or "instant"';
        }
        pace = parsed;
        break;
      }
      case '--reason': {
        const text = value();
        if (text === undefined || text.trim() === '') {
          return '--reason takes a text';
        }
        reason = text.trim();
        break;
      }
      default:
        if (argument.startsWith('--')) {
          return `unknown option ${argument}`;
        }
        positional.push(argument);
    }
  }
  const command = positional.at(0);
  if (command === undefined) {
    return 'a command is required';
  }
  return { command, interval, json, pace, positional: positional.slice(1), reason };
};

const pullRequestOf = (positional: readonly string[]): null | number => {
  const number = Number((positional[0] ?? '').replace(/^#/, ''));
  return Number.isInteger(number) && number > 0 ? number : null;
};

const durationOf = (durationMs: null | number): string =>
  durationMs === null ? '' : ` (${(durationMs / 1000).toFixed(1)}s)`;

export const humanLineOf = (event: CiEvent): null | string => {
  switch (event.kind) {
    case 'check.run':
      return `#${event.pullRequest} ci ${event.state}: ${event.detail}`;
    case 'ci.job':
      return event.state === 'queued'
        ? null
        : `#${event.pullRequest}   ${event.job}: ${event.state}`;
    case 'ci.run':
      return null;
    case 'ci.step':
      return event.state === 'started'
        ? null
        : [
            `#${event.pullRequest}   ${event.job} › ${event.step}: ` +
              `${event.state}${durationOf(event.durationMs)}`,
            ...(event.state === 'failed'
              ? event.output.map(line => `#${event.pullRequest}       ${line}`)
              : []),
          ].join('\n');
  }
};

export const main = async (
  argv: readonly string[],
  environment: CiCommandEnvironment,
): Promise<number> => {
  const { now, readWorkflow, signal, state, writeError, writeOutput } = environment;
  if (argv.includes('--help') || argv.includes('-h')) {
    writeOutput(Usage);
    return 0;
  }
  const parsed = parseArguments(argv);
  if (typeof parsed === 'string') {
    writeError(`ci: ${parsed}\n\n${Usage}`);
    return 2;
  }
  const print = (record: Record<string, unknown>, human: string): void => {
    writeOutput(parsed.json ? JSON.stringify(record) : human);
  };
  const emit = (event: CiEvent): void => {
    if (parsed.json) {
      writeOutput(JSON.stringify(event));
      return;
    }
    const line = humanLineOf(event);
    if (line !== null) {
      writeOutput(line);
    }
  };
  const log = (line: string): void => {
    (parsed.json ? writeError : writeOutput)(line);
  };
  const needsPullRequest = (): null | number => {
    const number = pullRequestOf(parsed.positional);
    if (number === null) {
      writeError(`ci ${parsed.command}: name a pull request number`);
    }
    return number;
  };
  switch (parsed.command) {
    case 'clear': {
      const number = needsPullRequest();
      if (number === null) {
        return 2;
      }
      state.clearOverride(number);
      print({ kind: 'ci.override', outcome: null, pullRequest: number }, `#${number}: no override`);
      return 0;
    }
    case 'fail':
    case 'pass': {
      const number = needsPullRequest();
      if (number === null) {
        return 2;
      }
      if (parsed.command === 'fail' && parsed.reason === null) {
        writeError('ci fail: --reason <text> is required');
        return 2;
      }
      const override = state.setOverride(number, parsed.command, parsed.reason, now());
      print(
        { kind: 'ci.override', pullRequest: number, ...override },
        `#${number}: the next run will ${parsed.command}` +
          (parsed.reason === null ? '' : ` with "${describeStatus(parsed.reason)}"`),
      );
      return 0;
    }
    case 'pace': {
      const pace = parsePace(parsed.positional[0] ?? '');
      if (pace === null) {
        writeError('ci pace: give a number of seconds or "instant"');
        return 2;
      }
      state.setPace(pace);
      print({ kind: 'ci.pace', pace }, `pace: ${paceLabel(pace)}`);
      return 0;
    }
    case 'plant': {
      const number = needsPullRequest();
      if (number === null) {
        return 2;
      }
      const { github } = environment.buildRunEnvironment(emit);
      const pullRequest = await github.pullRequest(number);
      if (!isPlantable(pullRequest, await github.viewer())) {
        writeError(`ci plant: the signed-in account did not open #${number} from this repository`);
        return 1;
      }
      const planted = environment.plant(pullRequest);
      if (planted === null) {
        writeError(`ci plant: no file #${number} changed has a place for a defect`);
        return 1;
      }
      state.recordPlanted(number, planted);
      print({ kind: 'ci.planted', pullRequest: number, ...planted }, plantedLine(number, planted));
      return 0;
    }
    case 'run': {
      const number = needsPullRequest();
      if (number === null) {
        return 2;
      }
      const runEnvironment = environment.buildRunEnvironment(emit);
      const pullRequest = await runEnvironment.github.pullRequest(number);
      const outcome = await SimulatedRun.of(runEnvironment, {
        attempt: nextAttempt(state.lastRun(number), pullRequest.headSha),
        pace: parsed.pace ?? state.read().pace,
        pullRequest,
        signal,
      }).execute();
      log(`#${number}: ${outcomeLine(outcome)}`);
      return outcome.kind === 'finished' && !outcome.passed ? 3 : 0;
    }
    case 'status': {
      const current = state.read();
      if (parsed.json) {
        writeOutput(JSON.stringify({ kind: 'ci.status', ...current }));
        return 0;
      }
      writeOutput(`pace: ${paceLabel(current.pace)}`);
      const overrides = Object.entries(current.overrides);
      writeOutput(overrides.length === 0 ? 'overrides: none' : 'overrides:');
      for (const [number, override] of overrides) {
        writeOutput(
          `  #${number}: next run will ${override.outcome}` +
            (override.reason === null ? '' : ` (${override.reason})`),
        );
      }
      for (const [number, planted] of Object.entries(current.planted)) {
        writeOutput(plantedLine(Number(number), planted));
      }
      const runs = Object.values(current.runs).sort(
        (left, right) => left.pullRequest - right.pullRequest,
      );
      writeOutput(runs.length === 0 ? 'runs: none' : 'runs:');
      for (const run of runs) {
        writeOutput(
          `  #${run.pullRequest} ${run.headSha.slice(0, 7)} attempt ${run.attempt}: ` +
            `${run.state} · ${run.description}`,
        );
      }
      return 0;
    }
    case 'watch': {
      if (parsed.pace !== null) {
        state.setPace(parsed.pace);
      }
      const runEnvironment = environment.buildRunEnvironment(emit);
      await CiWatcher.of(runEnvironment, {
        ciFailures: environment.ciFailures,
        intervalSeconds: parsed.interval,
        log,
        plant: environment.plant,
        readWorkflow,
        signal,
      }).run();
      return 0;
    }
    default:
      writeError(`ci: unknown command ${parsed.command}\n\n${Usage}`);
      return 2;
  }
};

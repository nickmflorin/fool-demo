import { DateTime } from 'luxon';
import {
  ArgumentsError,
  ArgumentsErrorKind,
  Command,
  InvalidArgumentError,
} from '@larder/node-lib/cli';
import type { Result } from '@tooling/lib/errors';
import { positiveIntegerOf } from '@tooling/lib/integers';
import type {
  OperationRequest,
  OperationStackPair,
  ParallelReviewCorpusSelection,
} from '@tooling/monorepo/model';
import {
  OperationUnit,
  OperationUnits,
  ParallelReviewCorpus,
  ParallelReviewPlan,
  PullRequestOperation,
  ReviewParallelMode,
  StackOrderings,
} from '@tooling/monorepo/model';

import type {
  OperationPlanArguments,
  OperationProgressEntries,
  PlanEntry,
  RunningProgressEntries,
} from './types.mts';

import { PlanEntryPattern, RunningStartSeparator, StackEntryPattern } from './constants.mts';

const parallelModeOf = (value: string): ReviewParallelMode => {
  const modes = Object.values(ReviewParallelMode);
  const mode = modes.find(member => member === value);
  if (mode === undefined) {
    throw new InvalidArgumentError(`expected one of ${modes.join(', ')}`);
  }
  return mode;
};

const countOf = (value: string): number => {
  const count = positiveIntegerOf(value);
  if (count === null) {
    throw new InvalidArgumentError('expected a positive integer');
  }
  return count;
};

const collectedUnits = (
  value: string,
  previous: readonly OperationRequest[] = [],
): OperationRequest[] => {
  const request = OperationUnit.requestOfKey(value);
  if (request === null) {
    throw new InvalidArgumentError(
      'expected <number>:<operation>, the operation a pull request operation such as review',
    );
  }
  // <--- DEMO ONLY ---> implement: an issue-implementing unit on the status board, for unattended runs
  const { operation } = request;
  if (operation === PullRequestOperation.Implement) {
    throw new InvalidArgumentError(
      "an implement unit is an issue's and no pull request's, so the issues-implementing " +
        'skill starts it and this plan schedules none',
    );
  }
  operation satisfies
    | typeof PullRequestOperation.Address
    | typeof PullRequestOperation.FixCi
    | typeof PullRequestOperation.Land
    | typeof PullRequestOperation.Rebase
    | typeof PullRequestOperation.ReReview
    | typeof PullRequestOperation.Restack
    | typeof PullRequestOperation.Review
    | typeof PullRequestOperation.Verify;
  return [...previous, request];
};

const collectedProgress = (
  value: string,
  previous: OperationProgressEntries = { readers: [], units: [] },
): OperationProgressEntries =>
  value.split(',').reduce<OperationProgressEntries>((entries, key) => {
    const request = OperationUnit.requestOfKey(key);
    if (request !== null) {
      return { ...entries, units: [...entries.units, request] };
    }
    const reader = ParallelReviewPlan.readerOfKey(key);
    if (reader === null) {
      throw new InvalidArgumentError(
        'expected <number>:<operation>, or under a pool <number>:<reader>, comma separated',
      );
    }
    return { ...entries, readers: [...entries.readers, reader] };
  }, previous);

const isValidDateTime = (value: DateTime): value is DateTime<true> => value.isValid;

const startTimeOf = (text: string): DateTime<true> => {
  const startedAt = DateTime.fromISO(text, { zone: 'utc' });
  if (!isValidDateTime(startedAt)) {
    throw new InvalidArgumentError('expected an ISO 8601 start time after the unit');
  }
  return startedAt;
};

const collectedRunning = (
  value: string,
  previous: RunningProgressEntries = { readers: [], units: [] },
): RunningProgressEntries =>
  value.split(',').reduce<RunningProgressEntries>((entries, entry) => {
    const separator = entry.indexOf(RunningStartSeparator);
    const key = separator === -1 ? entry : entry.slice(0, separator);
    const startedText = separator === -1 ? undefined : entry.slice(separator + 1);
    if (startedText?.includes(RunningStartSeparator) === true) {
      throw new InvalidArgumentError('expected one start time per entry');
    }
    const request = OperationUnit.requestOfKey(key);
    if (request !== null) {
      if (startedText === undefined) {
        throw new InvalidArgumentError(
          'a running unit needs its start time, as <number>:<operation>=<ISO time>',
        );
      }
      return {
        ...entries,
        units: [...entries.units, { ...request, startedAt: startTimeOf(startedText) }],
      };
    }
    const reader = startedText === undefined ? ParallelReviewPlan.readerOfKey(key) : null;
    if (reader === null) {
      throw new InvalidArgumentError(
        'expected <number>:<operation>=<ISO time>, or under a pool <number>:<reader>, comma ' +
          'separated',
      );
    }
    return { ...entries, readers: [...entries.readers, reader] };
  }, previous);

const planEntryOf = (entry: string): PlanEntry => {
  const groups = PlanEntryPattern.exec(entry)?.groups;
  if (groups?.path === undefined) {
    throw new InvalidArgumentError(
      'each --plan entry is <number>:<file>, the number a positive integer',
    );
  }
  return { number: Number(groups.number), path: groups.path };
};

const collectedPlanEntries = (value: string, previous: readonly PlanEntry[] = []): PlanEntry[] => [
  ...previous,
  ...value.split(',').map(planEntryOf),
];

const collectedStacks = (
  value: string,
  previous: readonly OperationStackPair[] = [],
): OperationStackPair[] => {
  const groups = StackEntryPattern.exec(value)?.groups;
  if (groups === undefined || groups.lower === groups.upper) {
    throw new InvalidArgumentError('expected <lower>:<upper>, two different pull request numbers');
  }
  return [...previous, { lower: Number(groups.lower), upper: Number(groups.upper) }];
};

const collectedTakeovers = (value: string, previous: readonly number[] = []): number[] => [
  ...previous,
  countOf(value),
];

const OperationPlanCommand = Command.named('plan')
  .option(
    '--unit <number:operation>',
    'a unit to plan, repeatable, in the order the units start',
    collectedUnits,
  )
  .option(
    '--running <keys>',
    'comma separated units already running as <number>:<operation>=<ISO start time>, and under ' +
      'a pool the readers already running as <number>:<reader>, repeatable',
    collectedRunning,
  )
  .option(
    '--done <keys>',
    'comma separated units already done as <number>:<operation>, and under a pool the readers ' +
      'already done as <number>:<reader>, repeatable',
    collectedProgress,
  )
  .option(
    '--plan <entries>',
    'comma separated <number>:<file> pairs, each naming a plan file the rule bundler wrote',
    collectedPlanEntries,
  )
  .option(
    '--run-plan <file>',
    'the plan file the rule bundler wrote for the whole run, in place of --plan',
  )
  .option('--reviews', 'print the review view of the plan in place of the whole plan')
  .option(
    '--stack <lower:upper>',
    "a pull request stacked on the one below it, ordered by the overlap of the lower one's " +
      "open findings with the upper one's files, repeatable",
    collectedStacks,
  )
  .option(
    '--takeover <number>',
    "another author's pull request the developer took over, whose writing units are scheduled, " +
      'repeatable',
    collectedTakeovers,
  )
  .option(
    '--parallel <mode>',
    'the parallel mode for this run: auto, sessions, agents or pool',
    parallelModeOf,
  )
  .option('--max-subagents <count>', 'the subagent cap for this run', countOf)
  .option('--max-sessions <count>', 'the session cap for this run', countOf)
  .option('--session <id>', 'the id of the calling session, which owns the work it starts')
  .option('--json', 'print the plan as JSON');

const invalid = <Data,>(detail: string): Result<Data, ArgumentsError> => ({
  error: new ArgumentsError({ detail, kind: ArgumentsErrorKind.Invalid }),
});

const planSelectionOf = (
  options: { readonly plan?: readonly PlanEntry[]; readonly runPlan?: string },
  reviewPullRequests: readonly number[],
): Result<null | ParallelReviewCorpusSelection, ArgumentsError> => {
  if (options.runPlan !== undefined) {
    if (options.plan !== undefined) {
      return invalid('--run-plan takes the place of --plan, so the two are never given together');
    }
    return { data: { corpus: ParallelReviewCorpus.Run, path: options.runPlan } };
  }
  if (options.plan === undefined) {
    return { data: null };
  }
  const named = new Set(reviewPullRequests);
  const unnamed = options.plan.find(entry => !named.has(entry.number));
  if (unnamed !== undefined) {
    return invalid(
      `--plan names ${unnamed.number}, which is not among the pull requests with a review or ` +
        're-review unit',
    );
  }
  return { data: { corpus: ParallelReviewCorpus.PullRequest, entries: options.plan } };
};

/**
 * Parses the command line of the plan command.
 *
 * It refuses a command line with no `--unit` or no `--session`, a `--running` entry that is neither
 * an operation unit `<number>:<operation>[@<baseHead>]=<ISO time>` nor a reader
 * `<number>:<reader>`, a `--done` key that is neither an operation unit nor a reader, a `--stack`
 * pair that forms no stack, `--plan` given beside `--run-plan`, and a `--plan` entry that is not
 * `<number>:<file>` or that names a pull request with no review or re-review unit.
 */
export const parseOperationPlanArguments = (
  argv: readonly string[],
): Result<OperationPlanArguments, ArgumentsError> => {
  const { data, error } = OperationPlanCommand.parseArguments(argv);
  if (error !== undefined) {
    return { error };
  }
  const requested = data.options.unit ?? [];
  if (requested.length === 0) {
    return invalid('--unit names at least one <number>:<operation> to plan');
  }
  if (data.options.session === undefined || data.options.session === '') {
    return invalid('--session needs the calling session id, which owns the work it starts');
  }
  const stackDefect = StackOrderings.defectOf(data.options.stack ?? []);
  if (stackDefect !== null) {
    return invalid(`--stack names no stack: ${stackDefect}`);
  }
  const running = data.options.running?.units ?? [];
  const reviewPullRequests = OperationUnits.readingPullRequestsOf({ requested, running });
  const plans = planSelectionOf(data.options, reviewPullRequests ?? []);
  if (plans.error !== undefined) {
    return { error: plans.error };
  }
  return {
    data: {
      done: data.options.done?.units ?? [],
      json: data.options.json === true,
      limits: {
        maxSessions: data.options.maxSessions,
        maxSubagents: data.options.maxSubagents,
        mode: data.options.parallel,
      },
      plans: plans.data,
      progress: {
        done: data.options.done?.readers ?? [],
        running: data.options.running?.readers ?? [],
      },
      requested,
      reviewPullRequests,
      reviews: data.options.reviews === true,
      running,
      session: data.options.session,
      stacks: data.options.stack ?? [],
      takeovers: data.options.takeover ?? [],
    },
  };
};

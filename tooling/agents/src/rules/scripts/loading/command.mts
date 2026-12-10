import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { stdout } from '@larder/node-lib/output/stdout';
import { mainCheckoutOf } from '@tooling/github/checkouts';
import { positiveIntegerOf } from '@tooling/lib/integers';
import type { ILibraryRule, IRepository } from '@tooling/monorepo/model';
import {
  GateProposal,
  GateProposalsSchema,
  libraryEntries,
  RecordedWrite,
  RecordedWriteSchema,
  SessionTranscript,
} from '@tooling/monorepo/model';

import type { LoadingSummary, LoadingTable, Spread } from './measure.mts';
import type { HeldSizes, LoadingReplaySummary, SizeHistogram } from './replay.mts';
import type { GateCostCounts } from './tallies.mts';
import type { DateTime } from 'luxon';
import type { ZodType, ZodTypeDef } from 'zod';

import { tokens } from '../../../context-budget/index.mts';

import { LoadingContext, LoadingTally } from './measure.mts';
import { LoadingReplay } from './replay.mts';
import { DispatchResumption, UnknownCell } from './tables.mts';

export const LoadingSubcommand = Object.freeze({ Measure: 'measure', Replay: 'replay' } as const);

export type LoadingSubcommand = (typeof LoadingSubcommand)[keyof typeof LoadingSubcommand];

export const LoadingFlag = Object.freeze({
  Out: '--out',
  Sample: '--sample',
  Session: '--session',
  Since: '--since',
  Transcripts: '--transcripts',
  Until: '--until',
  Writes: '--writes',
} as const);

export type LoadingFlag = (typeof LoadingFlag)[keyof typeof LoadingFlag];

export const LoadingOutputFile = Object.freeze({
  Replay: 'replay.json',
  Summary: 'summary.json',
  Writes: 'writes.jsonl',
} as const);

export type LoadingOutputFile = (typeof LoadingOutputFile)[keyof typeof LoadingOutputFile];

/**
 * Defines what a run takes from the machine: the home directory, the clock, a source of randomness
 * and the repository.
 */
export interface LoadingEnvironment {
  readonly home: string;
  readonly now: () => DateTime;
  readonly random: () => number;
  readonly repository: IRepository;
}

/**
 * Defines the settled arguments of one `replay` run.
 */
export interface LoadingReplayRun {
  readonly library: readonly ILibraryRule[];
  readonly out: string;
  readonly proposals: string;
  readonly random: () => number;
  readonly sampleSize: number;
  readonly writes: string;
}

/**
 * Defines the settled arguments of one `measure` run.
 */
export interface LoadingMeasureRun {
  readonly cardTokens: ReadonlyMap<string, number>;
  readonly checkoutRoot: string;
  readonly out: string;
  readonly projectsDirectory: string;
  readonly ruleTokens: ReadonlyMap<string, number>;
  /**
   * The id of the one session whose transcripts are measured, or `undefined` to measure every
   * session in the window.
   */
  readonly session: string | undefined;
  readonly since: string;
  /**
   * The end of the window, which defaults to now.
   *
   * Without an upper bound, a run made later adds about 3M tokens a day and stops being comparable
   * with a fixed window.
   */
  readonly until: string;
}

const Subcommands: ReadonlySet<string> = new Set(Object.values(LoadingSubcommand));
const DatePattern = /^\d{4}-\d{2}-\d{2}/;
const DefaultSampleSize = 25;

const isLoadingSubcommand = (value: string): value is LoadingSubcommand => Subcommands.has(value);

const flagValue = (args: readonly string[], flag: LoadingFlag): string | undefined => {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args.at(index + 1);
};

const requiredFlag = (args: readonly string[], flag: LoadingFlag): string => {
  const value = flagValue(args, flag);
  if (value === undefined || value.startsWith('--')) {
    throw new RangeError(`${flag} takes a value, such as \`${flag} <value>\`.`);
  }
  return value;
};

const optionalFlag = (args: readonly string[], flag: LoadingFlag): string | undefined =>
  args.includes(flag) ? requiredFlag(args, flag) : undefined;

const datedFlag = (flag: LoadingFlag, value: string): string => {
  if (!DatePattern.test(value)) {
    throw new RangeError(`${flag} takes a date, such as \`${flag} 2026-10-22\`.`);
  }
  return value;
};

/**
 * Parses the arguments of `measure` into a run.
 *
 * The checkout root resolves to the main checkout, because every worktree's transcripts are filed
 * under the main checkout's encoded path.
 */
export const loadingMeasureRunOf = (
  args: readonly string[],
  { home, now, repository }: LoadingEnvironment,
): LoadingMeasureRun => {
  const until = optionalFlag(args, LoadingFlag.Until);
  const transcripts = optionalFlag(args, LoadingFlag.Transcripts);
  return {
    cardTokens: new Map(repository.rules.map(rule => [rule.stem, rule.card.tokens])),
    checkoutRoot: mainCheckoutOf(repository.root) ?? repository.root,
    out: resolve(requiredFlag(args, LoadingFlag.Out)),
    projectsDirectory: resolve(transcripts ?? join(home, '.claude', 'projects')),
    ruleTokens: new Map(repository.rules.map(rule => [rule.stem, tokens(rule.bytes)])),
    session: optionalFlag(args, LoadingFlag.Session),
    since: datedFlag(LoadingFlag.Since, requiredFlag(args, LoadingFlag.Since)),
    until:
      until === undefined ? (now().toUTC().toISO() ?? '') : datedFlag(LoadingFlag.Until, until),
  };
};

const tsvOf = ({ header, rows }: LoadingTable): string =>
  `${[header, ...rows].map(row => row.join('\t')).join('\n')}\n`;

const thousands = (count: number): string => `${String(Math.round(count / 1000))}k`;

const spreadLine = (label: string, spread: Spread): string =>
  `${label}: median ${String(spread.median)}, p90 ${String(spread.p90)}, max ${String(spread.max)}`;

const countAndTokens = (count: number, tokenCount: number): string =>
  `${String(count)} (${thousands(tokenCount)} tokens)`;

const gateCostLinesOf = (context: LoadingContext, counts: GateCostCounts): string[] => [
  `gate denials, ${context}: ${String(counts.denials)} in ${String(counts.denialTurns)} turns ` +
    `(${String(counts.laterDenialTurns)} later), one rule: ` +
    `${String(counts.singleRuleDenials)} denials and ${String(counts.singleRuleTurns)} turns, ` +
    `cut ${String(counts.cutDenials)}, over budget ${String(counts.overBudgetDenials)}`,
  `gate cards, ${context}: carried ${countAndTokens(counts.cards, counts.cardTokens)}, ahead ` +
    `${countAndTokens(counts.aheadCards, counts.aheadCardTokens)}, sibling copies ` +
    `${countAndTokens(counts.siblingCards, counts.siblingCardTokens)}, preloaded again ` +
    `${countAndTokens(counts.preloadedRepeatCards, counts.preloadedRepeatCardTokens)}, ` +
    `repeated ${String(counts.repeatedCards)}, named as already in the conversation ` +
    String(counts.referencedCards),
];

/**
 * Formats a summary as the lines the command prints, with a line naming the cards priced at zero
 * where there are any.
 */
export const loadingSummaryLines = (summary: LoadingSummary): string[] => [
  `transcripts: main ${String(summary.transcripts.main)}, subagent ` +
    String(summary.transcripts.subagent),
  spreadLine('attachment tokens per main transcript', summary.attachmentTokens.main),
  spreadLine('attachment tokens per subagent transcript', summary.attachmentTokens.subagent),
  `denials: ${summary.denials.map(([kind, count]) => `${kind} ${String(count)}`).join(', ')}`,
  spreadLine('rules per write-gate denial', summary.rulesPerGate),
  ...Object.values(LoadingContext).flatMap(context =>
    gateCostLinesOf(context, summary.gateCost[context]),
  ),
  `contexts held: main ${String(summary.heldContexts.main)}, subagent ` +
    String(summary.heldContexts.subagent),
  `held tokens: main ${thousands(summary.heldTokens.main)}, subagent ` +
    thousands(summary.heldTokens.subagent),
  `held and then read: main ${thousands(summary.heldReadTokens.main)}, subagent ` +
    thousands(summary.heldReadTokens.subagent),
  `card held tokens: main ${thousands(summary.heldCardTokens.main)}, subagent ` +
    thousands(summary.heldCardTokens.subagent),
  `card held and then read: main ${thousands(summary.heldCardReadTokens.main)}, subagent ` +
    thousands(summary.heldCardReadTokens.subagent),
  ...(summary.unpricedCardStems.length === 0
    ? []
    : [
        'cards priced at zero for want of a current card, ' +
          `${String(summary.unpricedCardStems.length)}: ${summary.unpricedCardStems.join(', ')}`,
      ]),
  'spend per dispatch (agent, fresh or resumed, dispatches, tokens median/p90/max):',
  ...summary.spend.map(
    spend =>
      `  ${spend.agent} ` +
      `${spend.isResumed ? DispatchResumption.Resumed : DispatchResumption.Fresh} ` +
      `${String(spend.dispatches)}: ` +
      `${thousands(spend.tokens.median)}/${thousands(spend.tokens.p90)}/` +
      `${thousands(spend.tokens.max)}, gate reads ${thousands(spend.gateReadTokens.median)}/` +
      `${thousands(spend.gateReadTokens.p90)}/${thousands(spend.gateReadTokens.max)}`,
  ),
  `writes recorded: ${String(summary.writes)}`,
];

/**
 * Formats the agent rows of a summary as the lines the command prints, earliest start first, with
 * a row whose start time is unknown ahead of every other.
 */
export const loadingAgentLines = (summary: LoadingSummary): string[] =>
  summary.agents
    .toSorted((left, right) => (left.startedAt ?? '').localeCompare(right.startedAt ?? ''))
    .map(row => {
      const startingContext =
        row.startingContextTokens === null ? UnknownCell : String(row.startingContextTokens);
      return [
        `agent ${row.agent}: calls ${String(row.calls)}`,
        `starting context tokens ${startingContext}`,
        `rule read tokens ${String(row.ruleReadTokens)}`,
        `gate denials ${String(row.denials)}`,
        `advisory notices ${String(row.advisories)}`,
      ].join(', ');
    });

/**
 * Measures the transcripts in a run's window, of the run's session alone where it names one, writes
 * the tables and returns the summary.
 *
 * Transcripts are processed one at a time and never kept, because holding them all exhausts the
 * heap.
 */
export const runLoadingMeasure = (run: LoadingMeasureRun): LoadingSummary => {
  mkdirSync(run.out, { recursive: true });
  const writesPath = join(run.out, LoadingOutputFile.Writes);
  writeFileSync(writesPath, '');
  const tally = new LoadingTally({
    cardTokens: run.cardTokens,
    checkoutRoot: run.checkoutRoot,
    ruleTokens: run.ruleTokens,
  });
  const transcripts = SessionTranscript.allUnder({
    checkoutRoot: run.checkoutRoot,
    projectsDirectory: run.projectsDirectory,
  });
  for (const transcript of transcripts) {
    const startedAt = transcript.modifiedAt < run.since ? null : transcript.startedAt;
    if (
      startedAt !== null &&
      startedAt >= run.since &&
      startedAt < run.until &&
      (run.session === undefined || transcript.sessionId === run.session)
    ) {
      const lines = tally.add(transcript.before(run.until));
      if (lines.length > 0) {
        appendFileSync(writesPath, `${lines.join('\n')}\n`);
      }
    }
  }
  for (const table of tally.tables) {
    writeFileSync(join(run.out, table.file), tsvOf(table));
  }
  const summary = tally.summary;
  writeFileSync(join(run.out, LoadingOutputFile.Summary), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
};

const sampleSizeOf = (value: string): number => {
  const size = positiveIntegerOf(value);
  if (size === null) {
    throw new RangeError('--sample takes a positive whole number, such as `--sample 25`.');
  }
  return size;
};

/**
 * Parses the arguments of `replay` into a run.
 *
 * The default sample of 25 matches the review size of the hand-run audit.
 */
export const loadingReplayRunOf = (
  args: readonly string[],
  { random, repository }: LoadingEnvironment,
): LoadingReplayRun => {
  const proposals = args.at(0);
  if (proposals === undefined || proposals.startsWith('--')) {
    throw new RangeError('Name the proposals file, such as `replay proposals.json`.');
  }
  return {
    library: libraryEntries(repository.root),
    out: resolve(requiredFlag(args, LoadingFlag.Out)),
    proposals: resolve(proposals),
    random,
    sampleSize: args.includes(LoadingFlag.Sample)
      ? sampleSizeOf(requiredFlag(args, LoadingFlag.Sample))
      : DefaultSampleSize,
    writes: resolve(requiredFlag(args, LoadingFlag.Writes)),
  };
};

const parsedOrRangeError = <Output, Input>(
  schema: ZodType<Output, ZodTypeDef, Input>,
  { label, text }: { readonly label: string; readonly text: string },
): Output => {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new RangeError(`${label} is not valid JSON.`, { cause: error });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new RangeError(`${label} is not in the expected shape: ${parsed.error.message}`);
  }
  return parsed.data;
};

/**
 * Replays the recorded writes against the proposals, writes the report and returns the summary.
 */
export const runLoadingReplay = (run: LoadingReplayRun): LoadingReplaySummary => {
  const replay = new LoadingReplay({
    library: run.library,
    proposals: parsedOrRangeError(GateProposalsSchema, {
      label: run.proposals,
      text: readFileSync(run.proposals, 'utf8'),
    }).map(source => new GateProposal(source)),
    random: run.random,
    sampleSize: run.sampleSize,
  });
  for (const [index, line] of readFileSync(run.writes, 'utf8').split('\n').entries()) {
    if (line !== '') {
      replay.add(
        new RecordedWrite(
          parsedOrRangeError(RecordedWriteSchema, {
            label: `${run.writes}:${String(index + 1)}`,
            text: line,
          }),
        ),
      );
    }
  }
  mkdirSync(run.out, { recursive: true });
  const summary = replay.summary;
  writeFileSync(join(run.out, LoadingOutputFile.Replay), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
};

const contextsLine = ({ main, subagent }: Record<LoadingContext, number>): string =>
  `main ${String(main)}, subagent ${String(subagent)}`;

const histogramLines = (dimension: keyof HeldSizes, histogram: SizeHistogram): string[] => [
  `held writes by changed ${dimension} (held, on a thin card, on a thin card and small):`,
  ...Object.entries(histogram).flatMap(([context, buckets]) =>
    buckets.map(
      ({ held, label, small, thin }) =>
        `  ${context} ${label}: ${String(held)}, ${String(thin)}, ${String(small)}`,
    ),
  ),
];

/**
 * Formats a replay summary as the lines the command prints: the writes replayed and those not
 * judged, each proposal's result, the writes of each context held on a rule the context was not
 * held on, read or carded, then the size histograms by changed lines and by changed characters.
 */
export const loadingReplayLines = (summary: LoadingReplaySummary): string[] => [
  `writes replayed: ${String(summary.writes)}`,
  `writes not judged: ${String(summary.notJudged)}`,
  ...summary.proposals.map(
    proposal =>
      `${proposal.id} ${proposal.stem}: matched ${String(proposal.matched)}, writes held ` +
      `${String(proposal.writes.before)} -> ${String(proposal.writes.after)}, contexts held ` +
      `${contextsLine(proposal.contexts.before)} -> ${contextsLine(proposal.contexts.after)}, ` +
      `sampled ${String(proposal.sample.length)}`,
  ),
  'writes held on a rule their context was not held on, read or carded, by context:',
  ...summary.uncovered.map(({ context, writes }) => `  ${context}: ${String(writes)}`),
  ...histogramLines('lines', summary.sizes.lines),
  ...histogramLines('characters', summary.sizes.characters),
];

const SubcommandLines = {
  [LoadingSubcommand.Measure]: (args, environment) => {
    const run = loadingMeasureRunOf(args, environment);
    const summary = runLoadingMeasure(run);
    return [
      ...loadingSummaryLines(summary),
      ...(run.session === undefined ? [] : loadingAgentLines(summary)),
      `tables written to ${run.out}`,
    ];
  },
  [LoadingSubcommand.Replay]: (args, environment) => {
    const run = loadingReplayRunOf(args, environment);
    return [...loadingReplayLines(runLoadingReplay(run)), `replay written to ${run.out}`];
  },
} satisfies Record<
  LoadingSubcommand,
  (args: readonly string[], environment: LoadingEnvironment) => readonly string[]
>;

/**
 * Runs the named loading subcommand and returns the exit code: 1 for an unknown subcommand or a
 * `RangeError` raised while it runs, and 0 otherwise.
 */
export const rulesLoadingExitCode = (
  args: readonly string[],
  environment: LoadingEnvironment,
): number => {
  const subcommand = args.at(0);
  if (subcommand === undefined || !isLoadingSubcommand(subcommand)) {
    stdout.error(`Name a subcommand: ${[...Subcommands].join(', ')}.`);
    return 1;
  }
  let lines: readonly string[];
  try {
    lines = SubcommandLines[subcommand](args.slice(1), environment);
  } catch (error) {
    if (error instanceof RangeError) {
      stdout.error(error.message);
      return 1;
    }
    throw error;
  }
  for (const line of lines) {
    stdout.log(line);
  }
  return 0;
};

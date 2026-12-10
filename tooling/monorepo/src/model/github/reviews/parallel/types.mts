import type { FileNotFoundError, InvalidFileError, UnreadableFileError } from '@tooling/lib/errors';
import type { Subset } from '@tooling/lib/types';

import type {
  ParallelReviewCorpus,
  ParallelReviewModeSource,
  ParallelReviewShape,
} from './constants.mts';
import type { ReviewParallelMode } from '../classifications/constants.mts';
import type { ReviewParallelConfig } from '../classifications/types.mts';

/**
 * Defines the parallel settings a run sets in place of the configured ones, each absent where the
 * run leaves the configured one in force.
 */
export interface ParallelLimitsOverrides {
  readonly maxSessions?: number;
  readonly maxSubagents?: number;
  readonly mode?: ReviewParallelMode;
}

/**
 * Defines what an {@link IParallelLimits} is resolved from.
 */
export interface ParallelLimitsInputs {
  /**
   * The parallel group of the review config, the machine's overrides laid over it.
   */
  readonly config: ReviewParallelConfig;
  /**
   * Claude Code's own limit on concurrent subagents, absent where none is set.
   *
   * Claude Code reads it from the `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` environment variable, and
   * the configured cap cannot exceed it.
   */
  readonly harnessSubagentCap?: number;
  readonly limits: ParallelLimitsOverrides;
}

/**
 * Defines the parallel mode and the session and subagent caps a run works under.
 */
export interface IParallelLimits {
  readonly configSubagentCap: number;
  readonly harnessSubagentCap: null | number;
  readonly maxSessions: number;
  readonly maxSubagents: number;
  readonly mode: ReviewParallelMode;
  readonly modeSource: ParallelReviewModeSource;
  readonly subagentCap: number;
}

/**
 * Defines the readers of a pool already running and already done, each named by its reader key.
 */
export interface ParallelReviewReaderProgress {
  readonly done: readonly string[];
  readonly running: readonly string[];
}

/**
 * Defines the parallel limits a plan works under, with the progress of the readers already
 * launched.
 */
export interface ParallelReviewPlanSettings extends ParallelLimitsInputs {
  /**
   * The readers already running or done, which leave the pool's queue, the running ones holding
   * slots of the cap, or no progress where no reader has launched.
   */
  readonly progress?: ParallelReviewReaderProgress;
}

/**
 * Defines one pull request a parallel review plan reviews, with the readers its review launches.
 */
export interface ParallelReviewPullRequest {
  readonly number: number;
  readonly readers: readonly string[];
}

/**
 * Defines the pull requests a parallel review plan reviews, in the order the plan lists them.
 */
export type ParallelReviewPullRequests = readonly [
  ParallelReviewPullRequest,
  ...ParallelReviewPullRequest[],
];

/**
 * Defines what a {@link IParallelReviewPlan} is planned from.
 */
export interface ParallelReviewPlanInputs extends ParallelReviewPlanSettings {
  /**
   * The corpus the readers were planned from: one per pull request, or one for the whole run.
   */
  readonly corpus: ParallelReviewCorpus;
  /**
   * The pull requests to review, in the order the plan lists their reviews and readers.
   */
  readonly pullRequests: ParallelReviewPullRequests;
}

/**
 * Defines the corpus plans a run names: one plan file per pull request, or one plan file for the
 * whole run.
 */
export type ParallelReviewCorpusSelection =
  | {
      readonly corpus: typeof ParallelReviewCorpus.PullRequest;
      readonly entries: readonly ParallelReviewPlanEntry[];
      readonly path?: never;
    }
  | {
      readonly corpus: typeof ParallelReviewCorpus.Run;
      readonly entries?: never;
      readonly path: string;
    };

/**
 * Describes one `--plan` entry: a pull request's number and the path of its corpus plan.
 */
export interface ParallelReviewPlanEntry {
  readonly number: number;
  readonly path: string;
}

/**
 * Defines the inputs of a plan read from one corpus plan per pull request.
 */
export interface ParallelReviewPlanPullRequestReadOptions {
  readonly entries: readonly ParallelReviewPlanEntry[];
  readonly pullRequests: readonly [number, ...number[]];
  readonly settings: ParallelReviewPlanSettings;
}

/**
 * Defines what {@link ParallelReviewPlan.forOperations} reads an operation plan's review plan from.
 */
export interface ParallelReviewPlanOperations extends ParallelReviewPlanSettings {
  /**
   * The pull requests of the operation plan's review and re-review units, or `null` where it has
   * none.
   */
  readonly pullRequests: null | readonly [number, ...number[]];
  /**
   * The corpus plans the run names, or `null` where it names none.
   */
  readonly selection: null | ParallelReviewCorpusSelection;
}

/**
 * Defines the plan files the rule bundler wrote for one pull request, which may be none.
 */
export interface ParallelReviewPlanFiles {
  readonly number: number;
  readonly paths: readonly string[];
}

/**
 * Defines what a {@link IParallelReviewPlan} is read from where each pull request has a corpus of
 * its own: the plan files of each pull request, in the order the plan lists their reviews.
 */
export interface ParallelReviewPullRequestPlanSources extends ParallelReviewPlanSettings {
  readonly corpus: typeof ParallelReviewCorpus.PullRequest;
  readonly path?: never;
  /**
   * The plan files of each pull request, where one with none is reviewed by the lead reader alone
   * under every mode but sessions.
   */
  readonly pullRequests: readonly [ParallelReviewPlanFiles, ...ParallelReviewPlanFiles[]];
}

/**
 * Defines what a {@link IParallelReviewPlan} is read from where one corpus serves the whole run:
 * the run plan's file and the pull requests it serves.
 */
export interface ParallelReviewRunPlanSources extends ParallelReviewPlanSettings {
  readonly corpus: typeof ParallelReviewCorpus.Run;
  readonly path: string;
  /**
   * The pull requests to review, in the order the plan lists their reviews and readers.
   */
  readonly pullRequests: readonly [number, ...number[]];
}

/**
 * Defines what a {@link IParallelReviewPlan} is read from, by the corpus its readers come from:
 * {@link ParallelReviewPullRequestPlanSources} or {@link ParallelReviewRunPlanSources}.
 */
export type ParallelReviewPlanSources =
  | ParallelReviewPullRequestPlanSources
  | ParallelReviewRunPlanSources;

/**
 * Defines the errors reading a parallel review plan can raise.
 */
export type ParallelReviewPlanReadError =
  | FileNotFoundError
  | InvalidFileError
  | UnreadableFileError;

/**
 * Defines a run plan's readers grouped by the pull request each serves, beside the path of the file
 * they were read from.
 */
export interface ParallelReviewRunServing {
  readonly path: string;
  /**
   * The readers serving each pull request, keyed by its number.
   */
  readonly serving: ReadonlyMap<number, readonly string[]>;
}

/**
 * Defines one pull request's review as the plan sizes it.
 */
export interface ParallelReviewUnit {
  readonly number: number;
  /**
   * The readers the review launches in each pass of the whole run, a pass in which it launches
   * nothing kept as an empty list.
   */
  readonly passes: readonly (readonly string[])[];
  readonly readers: readonly string[];
  /**
   * The slots the review holds once all of it runs.
   *
   * Claude Code counts a subagent's own subagents against the same session total as the subagent,
   * so a review run as an orchestrating agent holds a slot for each of its readers beside its own.
   */
  readonly slots: number;
}

/**
 * Defines a requested mode the plan could not honor, and why it fell back to a pool.
 */
export interface ParallelReviewFallback {
  /**
   * The clause naming the limit the requested mode broke.
   */
  readonly reason: string;
  readonly requested: Subset<
    ReviewParallelMode,
    typeof ReviewParallelMode.Agents | typeof ReviewParallelMode.Sessions
  >;
}

/**
 * Defines the shape a parallel review plan chose, with the sentence that explains it.
 */
export interface ParallelReviewChoice {
  /**
   * The requested mode the plan fell back from, or `null` where it fell back from none.
   */
  readonly fallback: null | ParallelReviewFallback;
  /**
   * The sentence explaining the choice.
   */
  readonly reason: string;
  readonly shape: ParallelReviewShape;
}

/**
 * Defines the slots a set of reviews needs, with the clause naming what needs them.
 */
export interface ParallelReviewSlotNeed {
  readonly need: number;
  readonly subject: string;
}

/**
 * Defines the run's readers split into those that start now, those that wait and those held.
 */
export interface ParallelReviewReaderQueue {
  /**
   * The readers whose every review is barred from starting, which neither start nor wait for
   * slots.
   */
  readonly held: readonly string[];
  readonly now: readonly string[];
  readonly waiting: readonly string[];
}

/**
 * Defines where an operation plan places its reviews, which the run's readers are queued against.
 */
export interface ParallelReviewPlacement {
  /**
   * The pull requests whose reviews are barred from starting for a reason other than the cap.
   */
  readonly barred: ReadonlySet<number>;
  /**
   * The slots of the cap that running writing units take.
   */
  readonly occupiedSlots: number;
  /**
   * The pull requests whose reviews start.
   */
  readonly started: ReadonlySet<number>;
}

/**
 * Defines the run's readers not yet launched, split by whether any review they serve may start.
 */
export interface ParallelReviewReaderRemainder {
  /**
   * The readers whose every review is barred from starting.
   */
  readonly held: readonly string[];
  /**
   * The readers with a review that may start, in the order the plan lists them.
   */
  readonly queued: readonly string[];
}

/**
 * Describes a parallel review plan as its JSON prints it.
 */
export interface ParallelReviewPlanRecord {
  readonly cap: number;
  readonly fallback: null | ParallelReviewFallback;
  readonly mode: ReviewParallelMode;
  readonly modeSource: ParallelReviewModeSource;
  readonly reason: string;
  readonly shape: ParallelReviewShape;
  readonly sharedReaders: Partial<Record<string, readonly number[]>> | undefined;
  readonly subagentCap: number;
  readonly subagentCaps: { readonly config: number; readonly harness: null | number };
  readonly units: readonly ParallelReviewUnit[];
}

/**
 * Defines the shape reviews of several pull requests run in at once, and the size of each review in
 * that shape.
 */
export interface IParallelReviewPlan {
  /**
   * The most reviews, or for a subagent shape the most subagent slots, running at once.
   */
  readonly cap: number;
  /**
   * The subagent cap the review config sets.
   */
  readonly configSubagentCap: number;
  /**
   * The requested mode the plan fell back from, or `null` where it fell back from none.
   */
  readonly fallback: null | ParallelReviewFallback;
  /**
   * Claude Code's own limit on concurrent subagents, or `null` where none is set.
   *
   * Claude Code reads it from the `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` environment variable, and
   * the configured cap cannot exceed it.
   */
  readonly harnessSubagentCap: null | number;
  /**
   * The plan as JSON indented by two spaces.
   */
  readonly json: string;
  /**
   * The parallel mode the run sets, or the configured one where the run sets none.
   */
  readonly mode: ReviewParallelMode;
  /**
   * Where the mode came from.
   */
  readonly modeSource: ParallelReviewModeSource;
  /**
   * Resolves a reader's label in the plan's text, which names the pull requests the reader serves
   * where it serves more than one.
   */
  readerLabelOf(name: string): string;
  /**
   * Splits the run's readers into those that start, those that wait in the order they launch, and
   * those held because every review they serve is barred from starting.
   *
   * Under the pool shape the started reviews are not read: every reader neither running nor done
   * nor held queues in review order, and those that fit the slots left by the running readers and
   * the running writing units start now.
   *
   * @param {ParallelReviewPlacement} placement Where the operation plan places the reviews.
   */
  readerQueueOf(placement: ParallelReviewPlacement): ParallelReviewReaderQueue;
  /**
   * The sentence explaining the shape chosen.
   */
  readonly reason: string;
  /**
   * The plan's facts as one record, in the shape its JSON prints.
   */
  readonly record: ParallelReviewPlanRecord;
  /**
   * The way the reviews run at once.
   */
  readonly shape: ParallelReviewShape;
  /**
   * The readers that serve more than one pull request, each with the pull requests it serves.
   */
  readonly sharedReaders: Partial<Record<string, readonly number[]>>;
  /**
   * The slots each review holds, keyed by the number of its pull request.
   */
  readonly slotsByPullRequest: ReadonlyMap<number, number>;
  /**
   * The subagent cap in force, the lower of the run's or the configured cap and Claude Code's own.
   */
  readonly subagentCap: number;
  /**
   * The plan as plain text lines.
   */
  readonly text: string;
  /**
   * Each pull request's review, in the order the plan was given the pull requests.
   */
  readonly units: readonly ParallelReviewUnit[];
}

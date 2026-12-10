import { z } from 'zod';
import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { RuleDiffDismissals } from './rule-diff-dismissals.mts';
import type { RuleDiffPreparation } from './rule-diff-preparation.mts';
import type { RuleDiffRunRecords } from './rule-diff-run-records.mts';
import type { RuleDiffSettlements } from './rule-diff-settlements.mts';
import type { RuleDiffVerdicts } from './rule-diff-verdicts.mts';
import type { CheckTrigger } from '../../../config/checks.mts';
import type { DeprecatedDeclarations } from '../../jsdoc/deprecated-declarations.mts';
import type { CheckedFile, DiffRuleSelection, IRuleLibrary } from '../types.mts';

/**
 * Defines the outcomes of judging a changed file against the cards of the selected `diff` rules.
 */
export const RuleDiffVerdictKind = {
  Passed: 'passed',
  Violations: 'violations',
} as const;

export type RuleDiffVerdictKind = (typeof RuleDiffVerdictKind)[keyof typeof RuleDiffVerdictKind];

export const RuleDiffViolationSchema = z.object({
  file: z.string(),
  reason: z.string(),
  requirement: z.string(),
  rule: z.string(),
});

export const RuleDiffVerdictSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal(RuleDiffVerdictKind.Passed) }),
  z.object({
    kind: z.literal(RuleDiffVerdictKind.Violations),
    violations: z.array(RuleDiffViolationSchema).readonly(),
  }),
]);

/**
 * Defines a verdict as it is stored on disk, with the key it is filed under, the rules it was
 * judged against and the usage its judging cost.
 */
export const StoredRuleDiffVerdictSchema = z.object({
  at: z.string(),
  key: z.string(),
  rules: z.array(z.string()).readonly(),
  usage: z.object({
    costUsd: z.number(),
    durationMs: z.number(),
    inputTokens: z.number(),
    outputTokens: z.number(),
  }),
  verdict: RuleDiffVerdictSchema,
});

export type RuleDiffViolation = z.infer<typeof RuleDiffViolationSchema>;

export type RuleDiffVerdict = z.infer<typeof RuleDiffVerdictSchema>;

export type StoredRuleDiffVerdict = z.infer<typeof StoredRuleDiffVerdictSchema>;

export const RuleDiffDismissalSchema = z.object({
  at: z.string(),
  headBlob: z.string(),
  path: z.string(),
  requirement: z.string(),
  rule: z.string(),
});

export type RuleDiffDismissal = z.infer<typeof RuleDiffDismissalSchema>;

export type RuleDiffDismissalKey = Omit<RuleDiffDismissal, 'at'>;

export interface RuleDiffDismissOptions extends Omit<RuleDiffDismissal, 'headBlob'> {
  readonly heads: Pick<RuleDiffCheckoutReader, 'headBlobsOf'>;
  readonly requirements: readonly string[];
}

export interface RuleDiffDismissalsOptions {
  readonly root: string;
}

export interface RuleDiffDismissedFileMissingErrorConfig extends ToolingErrorConfig {
  readonly path: string;
}

/**
 * Thrown when a finding is dismissed for a path that is not a file in the checkout.
 */
export class RuleDiffDismissedFileMissingError extends ToolingError<RuleDiffDismissedFileMissingErrorConfig> {
  public get path(): string {
    return this.config.path;
  }

  protected describe(): string {
    return `${this.config.path} is not a file in this checkout, so it has no finding to dismiss.`;
  }
}

/**
 * Defines the rule and the typed requirement that matched none of its card's requirement lines.
 */
export interface RuleDiffRequirementUnmatchedErrorConfig extends ToolingErrorConfig {
  readonly requirement: string;
  readonly rule: string;
}

/**
 * Thrown when a dismissal's requirement matches no requirement line of the rule's card.
 */
export class RuleDiffRequirementUnmatchedError extends ToolingError<RuleDiffRequirementUnmatchedErrorConfig> {
  public get requirement(): string {
    return this.config.requirement;
  }

  public get rule(): string {
    return this.config.rule;
  }

  protected describe(): string {
    return `No requirement of ${this.config.rule} matches: ${this.config.requirement}`;
  }
}

/**
 * Defines the seam between real processes and a test's fake: whether a pid is alive, and how a
 * process group is killed.
 */
export interface ProcessControl {
  isAlive(pid: number): boolean;
  /**
   * Kills the process group a pid leads, and reports whether the kill counted: a group the process
   * may not signal is not ours, and a group that no longer exists counts.
   */
  killGroup(pid: number): boolean;
}

/**
 * Defines what a verdict's key is derived from: the file's blob, its blob at `HEAD`, its path and
 * the digest of the selected rules.
 */
export interface RuleDiffKeyParts {
  readonly blob: string;
  readonly configDigest: string;
  readonly headBlob: string;
  readonly path: string;
}

/**
 * Defines a claim on a key: the process that holds it and when it started.
 */
export interface RuleDiffRun {
  /**
   * Whether the process leads its own process group, so that a later supersede may kill the group.
   */
  readonly ownsGroup: boolean;
  readonly pid: number;
  readonly startedAt: string;
}

export interface RuleDiffClaimOptions extends RuleDiffRun {
  readonly key: string;
}

export interface RuleDiffAliasOptions {
  readonly from: string;
  readonly to: string;
}

export interface RuleDiffSupersedeOptions {
  readonly key: string;
  readonly path: string;
}

/**
 * Defines the queue of keys a background worker has yet to settle.
 */
export interface RuleDiffQueueOptions {
  readonly keys: readonly string[];
  readonly pid: number;
  readonly startedAt: string;
}

/**
 * Defines a key to take off a background worker's queue.
 */
export interface RuleDiffDequeueOptions {
  readonly key: string;
  readonly pid: number;
}

export interface RuleDiffVerdictsOptions {
  readonly clock: () => number;
  readonly processes?: ProcessControl;
  readonly root: string;
}

/**
 * Defines the options of a {@link RuleDiffVerdicts} store that the running process supplies rather
 * than the checkout.
 */
export type RuleDiffVerdictsProcess = Omit<RuleDiffVerdictsOptions, 'root'>;

export interface RuleDiffClaimHeldErrorConfig extends ToolingErrorConfig {
  readonly key: string;
  readonly pid: number;
}

/**
 * Thrown when a claim is requested for a key that a live process already holds.
 */
export class RuleDiffClaimHeldError extends ToolingError<RuleDiffClaimHeldErrorConfig> {
  public get key(): string {
    return this.config.key;
  }

  public get pid(): number {
    return this.config.pid;
  }

  protected describe(): string {
    return `The rule-diff run ${this.config.key} is already held by process ${this.config.pid}.`;
  }
}

/**
 * Defines how a file's judgment was settled: from a stored verdict, by a fresh judgment, by another
 * process already judging it, without a usable reply, or by a run that a newer edit of the same
 * path made obsolete.
 */
export const RuleDiffVia = Object.freeze({
  Cancelled: 'cancelled',
  Judged: 'judged',
  Running: 'running',
  Stored: 'stored',
  Unavailable: 'unavailable',
} as const);

export type RuleDiffVia = (typeof RuleDiffVia)[keyof typeof RuleDiffVia];

/**
 * Defines what a model call spent: its cost, its duration and its tokens.
 */
export interface RuleDiffUsage {
  readonly costUsd: number;
  readonly durationMs: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/**
 * Defines the discriminant of {@link RuleDiffJudgement}: `judged` where the model's reply was read,
 * and `unavailable` where it was not.
 */
export const RuleDiffJudgementKind = Object.freeze({
  Judged: 'judged',
  Unavailable: 'unavailable',
} as const);

export type RuleDiffJudgementKind =
  (typeof RuleDiffJudgementKind)[keyof typeof RuleDiffJudgementKind];

/**
 * Defines the outcome of one model call: the violations it reported with what it spent, or the
 * reason it could not be judged.
 */
export type RuleDiffJudgement =
  | {
      /**
       * The count of reported violations that screening dropped.
       */
      readonly dropped?: number;
      readonly kind: typeof RuleDiffJudgementKind.Judged;
      readonly reason?: never;
      readonly usage: RuleDiffUsage;
      readonly violations: readonly RuleDiffViolation[];
    }
  | {
      readonly dropped?: never;
      readonly kind: typeof RuleDiffJudgementKind.Unavailable;
      readonly reason: string;
      readonly usage?: never;
      readonly violations?: never;
    };

/**
 * Defines the seam through which a prompt is judged by the model, under an optional timeout in
 * milliseconds, against the expectation of the file and rules the prompt covers.
 */
export interface RuleDiffModelCaller {
  judge(
    prompt: string,
    expected: RuleDiffExpectation,
    timeoutMs?: number,
  ): Promise<RuleDiffJudgement>;
}

export interface RuleDiffStagedOption {
  readonly staged: boolean;
}

/**
 * Defines what the pass reads of a checkout: a file's working-tree blob, its blob at `HEAD` and its
 * diff against `HEAD`, which is null where it cannot be read.
 */
export interface RuleDiffCheckoutReader {
  blobsOf(paths: readonly string[], options: RuleDiffStagedOption): ReadonlyMap<string, string>;
  diffOf(path: string): null | string;
  headBlobsOf(paths: readonly string[]): ReadonlyMap<string, string>;
}

export interface RuleDiffRuleInput {
  readonly card: string;
  readonly paths: readonly string[];
  readonly stem: string;
}

/**
 * Defines a listed rule's stem with the requirement lines its card keeps.
 */
export interface RuleDiffRuleRequirements {
  readonly requirements: readonly string[];
  readonly stem: string;
}

/**
 * Defines what a model's reply is screened against: the judged file and the rules its prompt
 * listed, each with its requirement lines.
 */
export type RuleDiffExpectation = Pick<RuleDiffFileTask, 'path' | 'rules'>;

/**
 * Defines the violations kept after screening a reply, with the count of those dropped.
 */
export interface RuleDiffScreening {
  readonly dropped: number;
  readonly violations: readonly RuleDiffViolation[];
}

export interface RuleDiffFileInput {
  readonly diff: string;
  readonly path: string;
}

/**
 * Defines the discriminant of {@link RuleDiffPromptResult}: `prompt` where a prompt was built, and
 * `skipped` where a diff was too large to judge.
 */
export const RuleDiffPromptKind = Object.freeze({
  Prompt: 'prompt',
  Skipped: 'skipped',
} as const);

export type RuleDiffPromptKind = (typeof RuleDiffPromptKind)[keyof typeof RuleDiffPromptKind];

/**
 * Defines the outcome of building a prompt: the prompt, or the paths whose diffs were too large.
 */
export type RuleDiffPromptResult =
  | {
      readonly kind: typeof RuleDiffPromptKind.Prompt;
      readonly prompt: string;
      readonly skipped?: never;
    }
  | {
      readonly kind: typeof RuleDiffPromptKind.Skipped;
      readonly prompt?: never;
      readonly skipped: readonly string[];
    };

/**
 * Defines what a file's verdict key is derived from: its blobs, its path, the rules it is judged
 * against and the deprecated names its prompt lists.
 */
export interface RuleDiffFileKeyParts {
  readonly blob: string;
  readonly deprecatedNames: readonly string[];
  readonly headBlob: string;
  readonly path: string;
  readonly rules: readonly Pick<RuleDiffRuleInput, 'card' | 'stem'>[];
}

/**
 * Defines one file's judgment to settle: the prompt to judge, the key its verdict is stored under
 * and the rules the prompt was built from, each with its stem and requirement lines.
 */
export interface RuleDiffFileTask {
  readonly headBlob: string;
  readonly key: string;
  readonly path: string;
  readonly prompt: string;
  /**
   * The key the file's verdict would have been stored under before the checkers rewrote the file,
   * or `null` where the rewrite changed nothing.
   */
  readonly rewrittenFrom: null | string;
  /**
   * The rules the prompt lists, each with the requirement lines of its card.
   */
  readonly rules: readonly RuleDiffRuleRequirements[];
}

/**
 * Defines how the judgment of one file ended, discriminated by `via`.
 */
export type RuleDiffFileSettlement =
  | {
      readonly cancelled: null | string;
      /**
       * The count of reported violations that screening dropped.
       */
      readonly dropped?: number;
      readonly pid?: never;
      readonly reason?: never;
      readonly task: RuleDiffFileTask;
      readonly usage: RuleDiffUsage;
      readonly verdict: RuleDiffVerdict;
      readonly via: typeof RuleDiffVia.Judged;
    }
  | {
      readonly cancelled: null | string;
      readonly dropped?: never;
      readonly pid?: never;
      readonly reason: string;
      readonly task: RuleDiffFileTask;
      readonly usage?: never;
      readonly verdict?: never;
      readonly via: typeof RuleDiffVia.Unavailable;
    }
  | {
      readonly cancelled?: never;
      readonly dropped?: never;
      readonly pid: number;
      readonly reason?: never;
      readonly task: RuleDiffFileTask;
      readonly usage?: never;
      readonly verdict?: never;
      readonly via: typeof RuleDiffVia.Running;
    }
  | {
      readonly cancelled?: never;
      readonly dropped?: never;
      readonly pid?: never;
      readonly reason?: never;
      readonly task: RuleDiffFileTask;
      readonly usage?: never;
      readonly verdict: RuleDiffVerdict;
      readonly via: typeof RuleDiffVia.Stored;
    };

/**
 * Defines the settlements that a wait on another pass's claim on a file can end on.
 */
export type RuleDiffJoinedSettlement = Extract<
  RuleDiffFileSettlement,
  { readonly via: typeof RuleDiffVia.Running | typeof RuleDiffVia.Stored }
>;

export interface RuleDiffPreparedFile extends Omit<RuleDiffFileTask, 'prompt'> {
  readonly built: RuleDiffPromptResult;
}

/**
 * Defines the part of {@link DeprecatedDeclarations} that the preparation uses.
 */
export type RuleDiffDeprecations = Pick<DeprecatedDeclarations, 'names'>;

export interface RuleDiffPreparationSources {
  readonly blobsBeforeRewrite: ReadonlyMap<string, string>;
  readonly checkout: RuleDiffCheckoutReader;
  readonly deprecations: RuleDiffDeprecations;
  readonly files: readonly CheckedFile[];
  readonly selections: readonly DiffRuleSelection[];
}

export interface RuleDiffSettlementsParts {
  readonly timed: readonly RuleDiffTimedSettlement[];
  readonly waitedMs: number;
}

/**
 * Defines a settlement with the milliseconds from the start of the pipeline to its result.
 */
export interface RuleDiffTimedSettlement {
  readonly settlement: RuleDiffFileSettlement;
  readonly waitedMs: number;
}

/**
 * Defines the moment a wait for background judgments began and how many milliseconds it may last.
 */
export interface RuleDiffDeadline {
  readonly startedAt: number;
  readonly waitMs: number;
}

export interface RuleDiffJudgedViolation extends RuleDiffDismissalKey {
  readonly violation: RuleDiffViolation;
}

/**
 * Defines the record of one file's judgment within a run.
 */
export interface RuleDiffFileRecord {
  readonly key: string;
  readonly path: string;
  readonly via: RuleDiffVia;
  /**
   * The milliseconds from the start of the pipeline to this file's result, queue time included, and
   * `0` for a cancelled entry.
   */
  readonly waitedMs: number;
}

/**
 * Defines the record of one rule-diff run: when it ran, which files it judged and how each was
 * settled, what it found and what the model calls spent, summed over every file. Its `durationMs`
 * is the sum over the parallel model calls, and so not the run's wall time.
 */
export interface RuleDiffRunRecord extends RuleDiffUsage {
  readonly at: string;
  readonly fileCount: number;
  readonly files: readonly RuleDiffFileRecord[];
  readonly stems: readonly string[];
  readonly trigger: CheckTrigger;
  readonly violationCount: number;
  /**
   * The wall time of the whole run, in milliseconds.
   */
  readonly waitedMs: number;
}

/**
 * Defines the discriminant of {@link RuleDiffRecordOutcome}: `written` where the record was
 * appended, and `failed` where it was not.
 */
export const RuleDiffRecordKind = Object.freeze({
  Failed: 'failed',
  Written: 'written',
} as const);

export type RuleDiffRecordKind = (typeof RuleDiffRecordKind)[keyof typeof RuleDiffRecordKind];

/**
 * Defines the outcome of appending a run record: written, or failed with the reason.
 */
export type RuleDiffRecordOutcome =
  | { readonly kind: typeof RuleDiffRecordKind.Failed; readonly reason: string }
  | { readonly kind: typeof RuleDiffRecordKind.Written; readonly reason?: never };

export interface RuleDiffRunRecordsOptions {
  readonly root: string;
}

/**
 * Defines the part of {@link RuleDiffVerdicts} that the file judge uses.
 */
export type RuleDiffVerdictStore = Pick<
  RuleDiffVerdicts,
  | 'alias'
  | 'claim'
  | 'deferAlias'
  | 'dequeue'
  | 'queue'
  | 'read'
  | 'release'
  | 'runningFor'
  | 'supersede'
  | 'write'
>;

export interface RuleDiffFileJudgeOptions {
  readonly clock: () => number;
  /**
   * The hand-off of unsettled paths to background workers, answering whether any worker started,
   * and absent where the judge settles every file itself.
   */
  readonly handOff?: (paths: readonly string[]) => readonly string[];
  readonly judge: RuleDiffModelCaller;
  readonly now: () => string;
  readonly ownsGroup: boolean;
  readonly pid: number;
  readonly verdicts: RuleDiffVerdictStore;
}

export interface RuleDiffPassProcess extends Omit<RuleDiffFileJudgeOptions, 'verdicts'> {
  readonly checkout: RuleDiffCheckoutReader;
  /**
   * The wall clock in epoch milliseconds, which the verdict store measures a claim's age against.
   *
   * The pass's own `clock` is monotonic, counted from process start, and so is good for durations
   * alone, while a claim's start time is stored as an epoch ISO timestamp.
   */
  readonly epochClock: () => number;
}

export interface RuleDiffPassOptions extends Omit<RuleDiffPassProcess, 'epochClock'> {
  readonly deprecations: RuleDiffDeprecations;
  readonly dismissals: Pick<RuleDiffDismissals, 'active' | 'dismissalsOf' | 'listInForce'>;
  readonly library: Pick<IRuleLibrary, 'checkedAfterWriteFor'>;
  readonly records: Pick<RuleDiffRunRecords, 'append'>;
  readonly root: string;
  readonly verdicts: RuleDiffVerdictStore;
}

export interface RuleDiffRunResultParts {
  readonly at: string;
  readonly dismissals: Pick<RuleDiffDismissals, 'dismissalsOf'>;
  readonly inForceNotes: readonly string[];
  readonly preparation: RuleDiffPreparation;
  readonly settlements: RuleDiffSettlements;
  readonly trigger: CheckTrigger;
}

/**
 * Defines what a rule-diff run is asked to judge: the files, the trigger it runs at and each file's
 * blob from before the checkers rewrote it.
 */
export interface RuleDiffRequest {
  readonly blobsBeforeRewrite: ReadonlyMap<string, string>;
  readonly files: readonly string[];
  readonly trigger: CheckTrigger;
}

/**
 * Defines what a rule-diff run reports: its findings, the guidance for resolving them, its notes
 * and the files that passed.
 */
export interface RuleDiffReport {
  readonly findings: readonly string[];
  readonly guidance: string;
  readonly notes: readonly string[];
  readonly passed: readonly string[];
}

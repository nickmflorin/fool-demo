import type {
  ConfiguredSeverity as ConfiguredSeverityMembers,
  RuleCensusStatus as RuleCensusStatusMembers,
} from './constants.mts';
import type {
  LintMessageSchema,
  LintResultSchema,
  LintSeveritySchema,
  RuleCensusChildReportSchema,
} from './schemas.mts';
import type { WorkspaceRuleCensus } from './workspace-rule-census.mts';
import type { ChangedLinesDocument, IBranchChange } from '../diff/index.mts';
import type { IWorkspace } from '../workspace/index.mts';
import type { z } from 'zod';

export type LintSeverity = z.infer<typeof LintSeveritySchema>;

export type LintMessageData = z.infer<typeof LintMessageSchema>;

export type LintResultData = z.infer<typeof LintResultSchema>;

export type RuleCensusChildReport = z.infer<typeof RuleCensusChildReportSchema>;

export type ConfiguredSeverity =
  (typeof ConfiguredSeverityMembers)[keyof typeof ConfiguredSeverityMembers];

export type RuleCensusStatus =
  (typeof RuleCensusStatusMembers)[keyof typeof RuleCensusStatusMembers];

/**
 * Describes how a census child process ended, with what it wrote to each output stream.
 */
export interface RuleCensusRun {
  /**
   * The code the child exited with, or null where a signal ended it.
   */
  readonly exitCode: null | number;
  /**
   * The signal that ended the child, or null where it exited on its own.
   */
  readonly signal: null | string;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Defines what a runner is asked to measure: one rule in one workspace's directory.
 */
export interface RuleCensusRequest {
  readonly directory: string;
  readonly ruleId: string;
}

/**
 * Defines what a census calls to measure a rule in one workspace's directory.
 */
export interface RuleCensusRunner {
  /**
   * Measures the requested rule in the requested directory and reports how the measurement ended.
   */
  run(request: RuleCensusRequest): Promise<RuleCensusRun>;
}

/**
 * Defines one workspace a census measures.
 */
export interface RuleCensusTarget {
  readonly directory: string;
  readonly name: string;
}

/**
 * Defines a rule's findings counted per severity.
 */
export interface RuleCensusSeverityCounts {
  readonly error: number;
  readonly warn: number;
}

/**
 * Defines a rule's findings counted per message id, with a finding that has none counted under a
 * bucket of its own.
 */
export type RuleCensusMessageIdCounts = Readonly<Partial<Record<string, number>>>;

/**
 * Defines what one workspace's census holds once its measurement has ended, the failure and the
 * child's stderr of a failed one included.
 */
export interface WorkspaceRuleCensusData {
  readonly bySeverity: RuleCensusSeverityCounts;
  readonly configuredSeverity: ConfiguredSeverity | null;
  readonly failure: null | string;
  readonly files: readonly string[];
  readonly messageIdCounts: ReadonlyMap<string, number>;
  readonly name: string;
  readonly status: RuleCensusStatus;
  readonly stderr: string;
}

/**
 * Describes one workspace's census as it is serialized, with its message id counts as a plain
 * object and its total of findings added.
 */
export interface WorkspaceRuleCensusJson extends Omit<WorkspaceRuleCensusData, 'messageIdCounts'> {
  readonly byMessageId: RuleCensusMessageIdCounts;
  readonly total: number;
}

/**
 * Defines the child process run a workspace's census is read from.
 */
export interface WorkspaceRuleCensusFromRunOptions {
  readonly name: string;
  readonly ruleId: string;
  readonly run: RuleCensusRun;
}

/**
 * Defines what reading a child process run yields: the report it printed, or the failure that kept
 * it from printing one.
 */
export type WorkspaceRuleCensusReading =
  | { readonly failure: string; readonly report?: never }
  | { readonly failure?: never; readonly report: RuleCensusChildReport };

/**
 * Describes a whole census as it is serialized.
 */
export interface RuleCensusJson {
  readonly byMessageId: RuleCensusMessageIdCounts;
  readonly bySeverity: RuleCensusSeverityCounts;
  readonly failures: readonly WorkspaceRuleCensusJson[];
  readonly isConclusive: boolean;
  readonly overlaps: readonly string[];
  readonly rows: readonly WorkspaceRuleCensusJson[];
  readonly ruleId: string;
  readonly total: number;
}

/**
 * Defines what measuring one rule across a set of workspaces is given.
 */
export interface RuleCensusOptions {
  readonly onMeasured?: (row: WorkspaceRuleCensus) => void;
  readonly ruleId: string;
  readonly runner: RuleCensusRunner;
  readonly targets: readonly RuleCensusTarget[];
}

/**
 * Defines what reading a rule's configured severity from a sample of linted files is given.
 */
export interface RuleCensusSampledSeverityOptions {
  readonly configOf: (filePath: string) => Promise<unknown>;
  readonly filePaths: readonly string[];
  readonly ruleId: string;
}

/**
 * Defines what choosing the workspaces a census measures is given.
 */
export interface RuleCensusTargetsOptions {
  readonly requested: readonly string[];
  readonly root: string;
  readonly workspaces: readonly IWorkspace[];
}

/**
 * Defines the workspaces a census measures, with the requested names that matched none.
 */
export interface RuleCensusTargets {
  readonly targets: readonly RuleCensusTarget[];
  readonly unmatched: readonly string[];
}

/**
 * Defines one ESLint message together with the file it was reported in.
 */
export interface LocatedMessage {
  /**
   * The column ESLint reported, or 0 where it reported none.
   */
  readonly column: number;
  /**
   * The file's path relative to the repository root.
   */
  readonly file: string;
  /**
   * The line ESLint reported, or 0 where it reported none.
   */
  readonly line: number;
  readonly message: string;
  readonly ruleId: null | string;
  readonly severity: LintSeverity;
}

/**
 * Defines how many of one rule's warnings fall in one area.
 */
export interface AreaTally {
  /**
   * The leading directories of a file's path, which group the warnings under them.
   */
  readonly area: string;
  readonly warnings: number;
}

/**
 * Defines one rule's warnings counted across the files and the areas they fall in.
 */
export interface RuleTally {
  /**
   * The rule's warnings per area, the area with the most first.
   */
  readonly areas: readonly AreaTally[];
  /**
   * The number of distinct files carrying the rule's warnings.
   */
  readonly files: number;
  readonly ruleId: string;
  readonly warnings: number;
}

/**
 * Defines how a {@link LintDigest} sets the blocking warnings on changed lines apart and condenses
 * the rest.
 */
export interface DigestOptions {
  /**
   * The number of leading directories that name an area.
   */
  readonly areaDepth: number;
  /**
   * The directory an area is measured from, for a file inside it; a file outside it is measured
   * from the repository root.
   */
  readonly areaRoot: string;
  /**
   * The lines whose warnings are listed apart from every other warning, unless their rule is exempt
   * from failing on a changed line, or null where no branch change is known.
   */
  readonly changedLines: ChangedLinesDocument | null;
  /**
   * The prefixes of an area or a file path whose warnings stay listed one by one when their rule is
   * condensed.
   */
  readonly expandAreas: readonly string[];
  /**
   * The rules whose warnings are never condensed.
   */
  readonly expandRules: readonly string[];
  /**
   * The number of warnings a rule may carry before it is condensed, or null to condense no rule.
   */
  readonly threshold: null | number;
}

export interface LintReportReadOptions {
  /**
   * The repository root the report's file paths are made relative to.
   */
  readonly root: string;
}

/**
 * Defines the totals a {@link LintDigest} reports.
 */
export interface LintDigestCounts {
  /**
   * The number of warnings in {@link LintDigest.changedWarnings}.
   */
  readonly changedWarnings: number;
  readonly errors: number;
  /**
   * The number of files carrying any message.
   */
  readonly files: number;
  /**
   * The number of warnings, those on changed lines included.
   */
  readonly warnings: number;
}

/**
 * Defines a lint report arranged for reading, with the blocking warnings on a branch's changed
 * lines set apart and the rest condensed per rule past a threshold.
 */
export interface LintDigest {
  /**
   * The warnings on the branch's changed lines, less those of a rule exempt from failing there.
   */
  readonly changedWarnings: readonly LocatedMessage[];
  readonly counts: LintDigestCounts;
  readonly errors: readonly LocatedMessage[];
  /**
   * The warnings outside {@link LintDigest.changedWarnings} that are listed one by one, in file,
   * line and column order.
   */
  readonly listedWarnings: readonly LocatedMessage[];
  /**
   * The tallies of the warnings outside {@link LintDigest.changedWarnings} that are condensed
   * rather than listed, the rule with the most first.
   */
  readonly summarizedRules: readonly RuleTally[];
  /**
   * Every rule's tally over all its warnings, those on changed lines included, the rule with the
   * most first.
   */
  readonly tallies: readonly RuleTally[];
}

/**
 * Defines ESLint's report of a run, with every message placed at its repository-relative file.
 */
export interface ILintReport {
  /**
   * Selects the warnings on lines the branch touched, leaving out those on lines it only re-laid
   * out or left as the base had them and those of a rule exempt from failing on a changed line.
   */
  blockingWarnings(change: IBranchChange): readonly LocatedMessage[];
  /**
   * Arranges the report into a {@link LintDigest} under the given options.
   */
  digest(options: DigestOptions): LintDigest;
  readonly errors: readonly LocatedMessage[];
  /**
   * Every message, in file, line and column order.
   */
  readonly messages: readonly LocatedMessage[];
  readonly warnings: readonly LocatedMessage[];
}

import type {
  ConfiguredSeverity,
  RuleCensusMessageIdCounts,
  RuleCensusRun,
  RuleCensusSeverityCounts,
  WorkspaceRuleCensusData,
  WorkspaceRuleCensusFromRunOptions,
  WorkspaceRuleCensusJson,
  WorkspaceRuleCensusReading,
} from './types.mts';

import {
  ConfiguredSeverityByLevel,
  LintMessageLevel,
  NoMessageIdBucket,
  RuleCensusStatus,
  SeverityEnablesRule,
} from './constants.mts';
import { ResolvedConfigSchema, RuleCensusChildReportSchema, RuleEntrySchema } from './schemas.mts';

/**
 * Reads one workspace's census of an ESLint rule's findings from the way its child process ended.
 *
 * A child that failed is a failed row and never zero findings.
 */
export class WorkspaceRuleCensus {
  readonly #data: WorkspaceRuleCensusData;

  private constructor(data: WorkspaceRuleCensusData) {
    this.#data = data;
  }

  public get byMessageId(): RuleCensusMessageIdCounts {
    return Object.fromEntries(this.#data.messageIdCounts);
  }

  public get bySeverity(): RuleCensusSeverityCounts {
    return this.#data.bySeverity;
  }

  public get failure(): null | string {
    return this.#data.failure;
  }

  public get failureText(): string {
    return this.#data.failure ?? '';
  }

  public get files(): readonly string[] {
    return this.#data.files;
  }

  /**
   * Whether the rule is enabled in the workspace or reported something there.
   */
  public get isConfigured(): boolean {
    return (
      (this.#data.configuredSeverity !== null &&
        SeverityEnablesRule[this.#data.configuredSeverity]) ||
      this.total > 0
    );
  }

  public get json(): WorkspaceRuleCensusJson {
    return {
      byMessageId: this.byMessageId,
      bySeverity: this.#data.bySeverity,
      configuredSeverity: this.#data.configuredSeverity,
      failure: this.#data.failure,
      files: this.#data.files,
      name: this.#data.name,
      status: this.#data.status,
      stderr: this.#data.stderr,
      total: this.total,
    };
  }

  public get messageIdCounts(): ReadonlyMap<string, number> {
    return this.#data.messageIdCounts;
  }

  public get name(): string {
    return this.#data.name;
  }

  public get status(): WorkspaceRuleCensusData['status'] {
    return this.#data.status;
  }

  /**
   * The text the child process wrote to its error stream, kept for a failed row only.
   */
  public get stderr(): string {
    return this.#data.stderr;
  }

  public get total(): number {
    return this.#data.bySeverity.error + this.#data.bySeverity.warn;
  }

  private static read(run: RuleCensusRun): WorkspaceRuleCensusReading {
    if (run.exitCode === null) {
      return { failure: `killed by signal ${run.signal ?? 'unknown'}` };
    }
    if (run.exitCode !== 0) {
      return { failure: `exited with code ${run.exitCode}` };
    }
    try {
      return WorkspaceRuleCensus.validate(JSON.parse(run.stdout));
    } catch (error) {
      return { failure: `stdout is not JSON: ${String(error)}` };
    }
  }

  private static validate(payload: unknown): WorkspaceRuleCensusReading {
    const parsed = RuleCensusChildReportSchema.safeParse(payload);
    if (!parsed.success) {
      return { failure: `stdout is not a census report: ${parsed.error.message}` };
    }
    const fatal = parsed.data.results
      .flatMap(result => result.messages)
      .find(message => message.fatal === true);
    if (fatal !== undefined) {
      return { failure: `fatal message: ${fatal.message}` };
    }
    return { report: parsed.data };
  }

  /**
   * Reads the severity a rule is configured at from a file's resolved configuration, or null where
   * the configuration does not name the rule.
   */
  public static configuredSeverityIn(config: unknown, ruleId: string): ConfiguredSeverity | null {
    const parsedConfig = ResolvedConfigSchema.safeParse(config);
    if (!parsedConfig.success) {
      return null;
    }
    const parsedEntry = RuleEntrySchema.safeParse(parsedConfig.data.rules?.[ruleId]);
    return parsedEntry.success ? ConfiguredSeverityByLevel[parsedEntry.data] : null;
  }

  /**
   * Builds a workspace's census from the way its child process ended.
   *
   * Only the target rule's messages are counted, because with a rule filter set ESLint reports a
   * disable directive for every other rule as a message with a null rule id.
   */
  public static fromRun({
    name,
    ruleId,
    run,
  }: WorkspaceRuleCensusFromRunOptions): WorkspaceRuleCensus {
    const reading = WorkspaceRuleCensus.read(run);
    if (reading.failure !== undefined) {
      return new WorkspaceRuleCensus({
        bySeverity: { error: 0, warn: 0 },
        configuredSeverity: null,
        failure: reading.failure,
        files: [],
        messageIdCounts: new Map(),
        name,
        status: RuleCensusStatus.Failed,
        stderr: run.stderr,
      });
    }
    const { configuredSeverity, results } = reading.report;
    const findings = results.flatMap(result =>
      result.messages.filter(message => message.ruleId === ruleId),
    );
    const isEnabled = configuredSeverity !== null && SeverityEnablesRule[configuredSeverity];
    return new WorkspaceRuleCensus({
      bySeverity: {
        error: findings.filter(message => message.severity === LintMessageLevel.Error).length,
        warn: findings.filter(message => message.severity === LintMessageLevel.Warn).length,
      },
      configuredSeverity,
      failure: null,
      files: results.flatMap(result =>
        result.messages.some(message => message.ruleId === ruleId) ? [result.filePath] : [],
      ),
      messageIdCounts: WorkspaceRuleCensus.sum(
        findings.map(message => new Map([[message.messageId ?? NoMessageIdBucket, 1]])),
      ),
      name,
      status:
        !isEnabled && findings.length === 0
          ? RuleCensusStatus.Unconfigured
          : RuleCensusStatus.Measured,
      stderr: '',
    });
  }

  public static sum(tallies: readonly ReadonlyMap<string, number>[]): Map<string, number> {
    return tallies
      .flatMap(tally => [...tally])
      .reduce(
        (totals, [messageId, count]) => totals.set(messageId, (totals.get(messageId) ?? 0) + count),
        new Map<string, number>(),
      );
  }
}

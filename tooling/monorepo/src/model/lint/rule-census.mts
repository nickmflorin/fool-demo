import { textTableLinesOf } from '@tooling/lib/text-columns';

import type {
  ConfiguredSeverity,
  RuleCensusJson,
  RuleCensusMessageIdCounts,
  RuleCensusOptions,
  RuleCensusSampledSeverityOptions,
  RuleCensusSeverityCounts,
  RuleCensusTargets,
  RuleCensusTargetsOptions,
} from './types.mts';

import { Lazy } from '../base/index.mts';

import {
  RuleCensusColumnTitles,
  RuleCensusSampleLimit,
  RuleCensusStatus,
  SeverityEnablesRule,
} from './constants.mts';
import { WorkspaceRuleCensus } from './workspace-rule-census.mts';

/**
 * Measures one ESLint rule's findings across a set of workspaces.
 */
export class RuleCensus {
  readonly #rows: readonly WorkspaceRuleCensus[];
  readonly #messageIdCounts = new Lazy(
    (): ReadonlyMap<string, number> =>
      WorkspaceRuleCensus.sum(this.#rows.map(row => row.messageIdCounts)),
  );
  readonly #overlaps = new Lazy((): readonly string[] => {
    const rowCounts = this.#rows
      .flatMap(row => row.files)
      .reduce(
        (counts, file) => counts.set(file, (counts.get(file) ?? 0) + 1),
        new Map<string, number>(),
      );
    return [...rowCounts].flatMap(([file, count]) => (count > 1 ? [file] : []));
  });
  readonly #ruleId: string;
  readonly #text = new Lazy((): string => {
    const total = [
      'total',
      String(this.bySeverity.error),
      String(this.bySeverity.warn),
      String(this.total),
      RuleCensus.rankedMessageIds(this.#messageIdCounts.value),
    ];
    return [
      `rule ${this.#ruleId}`,
      ...textTableLinesOf(
        [...this.#rows.map(row => RuleCensus.cellsOf(row)), total],
        RuleCensusColumnTitles.map((title, column) => ({
          cellOf: (cells: readonly string[]) => cells.at(column),
          title,
        })),
      ),
      ...(this.#rows.some(row => row.isConfigured)
        ? []
        : [`no workspace configures ${this.#ruleId}`]),
      ...this.overlaps.map(file => `file in more than one workspace: ${file}`),
    ].join('\n');
  });

  private constructor(ruleId: string, rows: readonly WorkspaceRuleCensus[]) {
    this.#ruleId = ruleId;
    this.#rows = rows;
  }

  public get byMessageId(): RuleCensusMessageIdCounts {
    return Object.fromEntries(this.#messageIdCounts.value);
  }

  public get bySeverity(): RuleCensusSeverityCounts {
    return {
      error: this.#rows.reduce((sum, row) => sum + row.bySeverity.error, 0),
      warn: this.#rows.reduce((sum, row) => sum + row.bySeverity.warn, 0),
    };
  }

  public get exitCode(): 0 | 1 {
    return this.isConclusive ? 0 : 1;
  }

  public get failures(): readonly WorkspaceRuleCensus[] {
    return this.#rows.filter(row => row.status === RuleCensusStatus.Failed);
  }

  /**
   * Whether the census can be trusted: no workspace failed, no file was counted twice and some
   * workspace configures the rule.
   *
   * A rule configured in no workspace almost always means a mistyped rule id, which would otherwise
   * yield a silent zero in every workspace.
   */
  public get isConclusive(): boolean {
    return (
      this.failures.length === 0 &&
      this.overlaps.length === 0 &&
      this.#rows.some(row => row.isConfigured)
    );
  }

  public get json(): RuleCensusJson {
    return {
      byMessageId: this.byMessageId,
      bySeverity: this.bySeverity,
      failures: this.failures.map(row => row.json),
      isConclusive: this.isConclusive,
      overlaps: this.overlaps,
      rows: this.#rows.map(row => row.json),
      ruleId: this.#ruleId,
      total: this.total,
    };
  }

  public get overlaps(): readonly string[] {
    return this.#overlaps.value;
  }

  public get rows(): readonly WorkspaceRuleCensus[] {
    return this.#rows;
  }

  public get text(): string {
    return this.#text.value;
  }

  public get total(): number {
    return this.bySeverity.error + this.bySeverity.warn;
  }

  private static cellsOf(row: WorkspaceRuleCensus): readonly string[] {
    const cellsByStatus = {
      [RuleCensusStatus.Failed]: () => [
        row.name,
        `FAILED: ${row.failureText.replaceAll(/\s+/gu, ' ').trim()}`,
      ],
      [RuleCensusStatus.Measured]: () => [
        row.name,
        String(row.bySeverity.error),
        String(row.bySeverity.warn),
        String(row.total),
        RuleCensus.rankedMessageIds(row.messageIdCounts),
      ],
      [RuleCensusStatus.Unconfigured]: () => [row.name, '-', '-', '-', 'off'],
    } as const satisfies Record<
      (typeof RuleCensusStatus)[keyof typeof RuleCensusStatus],
      () => readonly string[]
    >;
    return cellsByStatus[row.status]();
  }

  private static rankedMessageIds(counts: ReadonlyMap<string, number>): string {
    return [...counts]
      .toSorted(([leftId, left], [rightId, right]) =>
        right === left ? leftId.localeCompare(rightId) : right - left,
      )
      .map(([messageId, count]) => `${messageId}=${count}`)
      .join(', ');
  }

  public static async measure(options: RuleCensusOptions): Promise<RuleCensus> {
    const rows = await options.targets.reduce<Promise<readonly WorkspaceRuleCensus[]>>(
      async (previous, target) => {
        const measured = await previous;
        const row = WorkspaceRuleCensus.fromRun({
          name: target.name,
          ruleId: options.ruleId,
          run: await options.runner.run({ directory: target.directory, ruleId: options.ruleId }),
        });
        options.onMeasured?.(row);
        return [...measured, row];
      },
      Promise.resolve([]),
    );
    return new RuleCensus(options.ruleId, rows);
  }

  /**
   * Resolves the severity a rule is configured at across a sample of files, preferring a severity
   * that enables the rule over one that turns it off.
   */
  public static async sampledSeverityOf({
    configOf,
    filePaths,
    ruleId,
  }: RuleCensusSampledSeverityOptions): Promise<ConfiguredSeverity | null> {
    const stride = Math.max(1, Math.ceil(filePaths.length / RuleCensusSampleLimit));
    const sampled = filePaths.filter((_, index) => index % stride === 0);

    const sampleFrom = async (
      index: number,
      offSeverity: ConfiguredSeverity | null,
    ): Promise<ConfiguredSeverity | null> => {
      const filePath = sampled.at(index);
      if (filePath === undefined) {
        return offSeverity;
      }
      const severity = WorkspaceRuleCensus.configuredSeverityIn(await configOf(filePath), ruleId);
      if (severity !== null && SeverityEnablesRule[severity]) {
        return severity;
      }
      return sampleFrom(index + 1, severity ?? offSeverity);
    };
    return sampleFrom(0, null);
  }

  /**
   * Selects the workspaces a census measures, the repository root and every workspace with an
   * `eslint` script, narrowed to the requested names or paths, and lists the requested entries that
   * matched none.
   */
  public static targetsOf({
    requested,
    root,
    workspaces,
  }: RuleCensusTargetsOptions): RuleCensusTargets {
    const candidates = [
      { directory: root, name: '.', path: '.' },
      ...workspaces
        .filter(workspace => workspace.scripts.has('eslint'))
        .map(workspace => ({
          directory: workspace.directory,
          name: String(workspace.name),
          path: String(workspace.path),
        })),
    ];

    const isRequested = (entry: string, candidate: (typeof candidates)[number]): boolean =>
      entry === candidate.name || entry === candidate.path;
    return {
      targets: candidates
        .filter(
          candidate =>
            requested.length === 0 || requested.some(entry => isRequested(entry, candidate)),
        )
        .map(({ directory, name }) => ({ directory, name })),
      unmatched: requested.filter(
        entry => !candidates.some(candidate => isRequested(entry, candidate)),
      ),
    };
  }
}

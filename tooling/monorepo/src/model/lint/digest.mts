import { isAbsolute, join, posix, relative } from 'node:path';

import { toPosixPath } from '@tooling/lib/fs';

import type {
  AreaTally,
  DigestOptions,
  ILintReport,
  LintDigest,
  LocatedMessage,
  RuleTally,
} from './types.mts';
import type { BlockingLines } from '../diff/index.mts';

import { isExemptFromChangedLines } from './exemptions.mts';

const UnattributedRule = 'eslint';

interface RuleSplit {
  readonly listed: readonly LocatedMessage[];
  readonly summary: null | RuleTally;
}

const compareText = (first: string, second: string): number => {
  if (first === second) {
    return 0;
  }
  return first < second ? -1 : 1;
};

/**
 * Orders two messages by file, then line, then column.
 */
export const compareLocations = (first: LocatedMessage, second: LocatedMessage): number =>
  compareText(first.file, second.file) || first.line - second.line || first.column - second.column;

/**
 * Answers whether a path is a prefix entry or sits beneath it, matching whole path segments, so an
 * entry `src/a` expands `src/a/b.ts` and never `src/abc`.
 */
const isUnder = (path: string, entry: string): boolean => {
  const prefix = entry.replace(/\/+$/u, '');
  return path === prefix || path.startsWith(`${prefix}/`);
};

const compareAreaTallies = (first: AreaTally, second: AreaTally): number =>
  second.warnings - first.warnings || compareText(first.area, second.area);

const compareRuleTallies = (first: RuleTally, second: RuleTally): number =>
  second.warnings - first.warnings || compareText(first.ruleId, second.ruleId);

const groupedByRule = (
  messages: readonly LocatedMessage[],
): ReadonlyMap<string, readonly LocatedMessage[]> => {
  const groups = new Map<string, LocatedMessage[]>();
  for (const message of messages) {
    const ruleId = message.ruleId ?? UnattributedRule;
    const group = groups.get(ruleId);
    if (group === undefined) {
      groups.set(ruleId, [message]);
    } else {
      group.push(message);
    }
  }
  return groups;
};

/**
 * Arranges a lint report's messages into a {@link LintDigest} under one set of
 * {@link DigestOptions}.
 */
export class DigestEngine {
  readonly #expandRules: ReadonlySet<string>;
  private readonly options: DigestOptions;
  private readonly root: string;

  private constructor(root: string, options: DigestOptions) {
    this.#expandRules = new Set(options.expandRules);
    this.options = options;
    this.root = root;
  }

  private areaOf(file: string): string {
    const fromAreaRoot = toPosixPath(relative(this.options.areaRoot, join(this.root, file)));
    const isOutside =
      fromAreaRoot === '..' || fromAreaRoot.startsWith('../') || isAbsolute(fromAreaRoot);
    return posix
      .dirname(isOutside ? file : fromAreaRoot)
      .split('/')
      .slice(0, this.options.areaDepth)
      .join('/');
  }

  private isExpandedByArea(message: LocatedMessage): boolean {
    const area = this.areaOf(message.file);
    return this.options.expandAreas.some(
      entry => isUnder(area, entry) || isUnder(message.file, entry),
    );
  }

  private isHeldOnChangedLine(message: LocatedMessage): boolean {
    if (isExemptFromChangedLines(message.ruleId)) {
      return false;
    }
    const lines: BlockingLines | undefined = this.options.changedLines?.files[message.file];
    if (lines === undefined) {
      return false;
    }
    return (
      lines === 'all' || lines.some(([start, end]) => message.line >= start && message.line <= end)
    );
  }

  private splitOf(ruleId: string, warnings: readonly LocatedMessage[]): RuleSplit {
    if (
      this.options.threshold === null ||
      warnings.length <= this.options.threshold ||
      this.#expandRules.has(ruleId)
    ) {
      return { listed: warnings, summary: null };
    }
    const condensed = warnings.filter(warning => !this.isExpandedByArea(warning));
    return {
      listed: warnings.filter(warning => this.isExpandedByArea(warning)),
      summary: condensed.length === 0 ? null : this.tallyOf(ruleId, condensed),
    };
  }

  private tallyOf(ruleId: string, warnings: readonly LocatedMessage[]): RuleTally {
    const areas = warnings.reduce((counts, warning) => {
      const area = this.areaOf(warning.file);
      return counts.set(area, (counts.get(area) ?? 0) + 1);
    }, new Map<string, number>());
    return {
      areas: Array.from(areas, ([area, count]): AreaTally => ({ area, warnings: count })).toSorted(
        compareAreaTallies,
      ),
      files: new Set(warnings.map(warning => warning.file)).size,
      ruleId,
      warnings: warnings.length,
    };
  }

  public static of(root: string, options: DigestOptions): DigestEngine {
    return new DigestEngine(root, options);
  }

  public digestOf(report: Pick<ILintReport, 'errors' | 'messages' | 'warnings'>): LintDigest {
    const changedWarnings = report.warnings.filter(warning => this.isHeldOnChangedLine(warning));
    const splits = Array.from(
      groupedByRule(report.warnings.filter(warning => !this.isHeldOnChangedLine(warning))),
      ([ruleId, warnings]) => this.splitOf(ruleId, warnings),
    );
    return {
      changedWarnings,
      counts: {
        changedWarnings: changedWarnings.length,
        errors: report.errors.length,
        files: new Set(report.messages.map(message => message.file)).size,
        warnings: report.warnings.length,
      },
      errors: report.errors,
      listedWarnings: splits.flatMap(split => split.listed).toSorted(compareLocations),
      summarizedRules: splits
        .flatMap(split => (split.summary === null ? [] : [split.summary]))
        .toSorted(compareRuleTallies),
      tallies: Array.from(groupedByRule(report.warnings), ([ruleId, warnings]) =>
        this.tallyOf(ruleId, warnings),
      ).toSorted(compareRuleTallies),
    };
  }
}

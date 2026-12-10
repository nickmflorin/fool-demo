import { relative } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { toPosixPath } from '@tooling/lib/fs';
import { readJsonFile } from '@tooling/lib/json-file';

import type {
  DigestOptions,
  ILintReport,
  LintDigest,
  LintReportReadOptions,
  LintResultData,
  LintSeverity,
  LocatedMessage,
} from './types.mts';
import type { JsonFileModelError } from '../base/index.mts';
import type { IBranchChange } from '../diff/index.mts';

import { Lazy } from '../base/index.mts';
import { DiffKind } from '../diff/index.mts';

import { compareLocations, DigestEngine } from './digest.mts';
import { isExemptFromChangedLines } from './exemptions.mts';
import { LintReportSchema } from './schemas.mts';

const IsWarning = { 1: true, 2: false } as const satisfies Record<LintSeverity, boolean>;

const BlocksPullRequest = {
  [DiffKind.LayoutOnly]: false,
  [DiffKind.Touched]: true,
  [DiffKind.Untouched]: false,
} as const satisfies Record<DiffKind, boolean>;

const reportedLineOf = (message: LocatedMessage): number | undefined =>
  message.line === 0 ? undefined : message.line;

/**
 * Places each message of ESLint's JSON report at its repository-relative file.
 */
export class LintReport implements ILintReport {
  readonly #errors = new Lazy((): readonly LocatedMessage[] =>
    this.messages.filter(message => !IsWarning[message.severity]),
  );
  private readonly results: readonly LintResultData[];
  private readonly root: string;
  readonly #messages = new Lazy((): readonly LocatedMessage[] =>
    this.results
      .flatMap(result => {
        const file = toPosixPath(relative(this.root, result.filePath));
        return result.messages.map(
          (message): LocatedMessage => ({
            column: message.column ?? 0,
            file,
            line: message.line ?? 0,
            message: message.message,
            ruleId: message.ruleId,
            severity: message.severity,
          }),
        );
      })
      .toSorted(compareLocations),
  );
  readonly #warnings = new Lazy((): readonly LocatedMessage[] =>
    this.messages.filter(message => IsWarning[message.severity]),
  );

  private constructor(results: readonly LintResultData[], root: string) {
    this.results = results;
    this.root = root;
  }

  public get errors(): readonly LocatedMessage[] {
    return this.#errors.value;
  }

  public get messages(): readonly LocatedMessage[] {
    return this.#messages.value;
  }

  public get warnings(): readonly LocatedMessage[] {
    return this.#warnings.value;
  }

  public static of(results: readonly LintResultData[], root: string): LintReport {
    return new LintReport(results, root);
  }

  public static read(
    path: string,
    { root }: LintReportReadOptions,
  ): Result<ILintReport, JsonFileModelError> {
    const file = readJsonFile(path, { requireExistence: true, schema: LintReportSchema });
    return file.error === undefined
      ? { data: LintReport.of(file.data, root) }
      : { error: file.error };
  }

  public blockingWarnings(change: IBranchChange): readonly LocatedMessage[] {
    return this.warnings.filter(
      warning =>
        !isExemptFromChangedLines(warning.ruleId) &&
        BlocksPullRequest[change.kindOf(warning.file, reportedLineOf(warning))],
    );
  }

  public digest(options: DigestOptions): LintDigest {
    return DigestEngine.of(this.root, options).digestOf(this);
  }
}

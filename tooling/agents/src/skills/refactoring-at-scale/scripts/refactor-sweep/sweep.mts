import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { git } from '@tooling/github/git';
import { SweepKind } from '@tooling/monorepo/config/sweeps';

import type { ScopeArea, ScopeSource, ShardRole, SweepShard } from '../../../../sweeps/index.mts';

import { roleOf, Sweep, sweepArgumentsOf } from '../../../../sweeps/index.mts';

const ExtraFlags = ['codemod', 'filesPerShard'] as const;
const DefaultFilesPerShard = 8;
const RunName = 'run.json';
const DiffStatName = 'codemod.diffstat';
const CircleBackNote =
  'Run `yarn workspace @tooling/agents bulk-edit code` before dispatching the area agents, ' +
  '`bulk-edit off` after, then the circle-back: typecheck of each affected workspace, the specs ' +
  'brought to the new signatures, the doc-debt sweep, then lint, the suites and the validators ' +
  'once.';

/**
 * Defines the command-line arguments of the refactor sweep, as {@link refactorSweepArgumentsOf}
 * parses them.
 */
export interface RefactorSweepArguments {
  readonly all: boolean;
  readonly branch: string | undefined;
  readonly codemod: string | undefined;
  readonly exclude: readonly string[];
  readonly filesPerShard: number;
  readonly out: string;
  readonly scope: readonly string[];
  readonly split: number;
}

/**
 * Defines one shard of an area's brief: the files one area agent takes, all of one role.
 */
export interface RefactorBriefShard {
  readonly dir: string;
  readonly files: readonly string[];
  readonly role: ShardRole;
}

/**
 * Defines what the sweep prepared for one area: its brief, its shards and its file count.
 */
export interface RefactorAreaSummary {
  readonly briefPath: string;
  readonly files: number;
  readonly name: string;
  readonly shards: readonly RefactorBriefShard[];
}

/**
 * Defines the record of a refactor run, written beside its shards before the codemod runs.
 *
 * The base commit is taken before anything changes because the circle-back diffs behavior against a
 * fixed point, however many commits the run goes on to make.
 */
export interface RefactorRunRecord {
  readonly baseCommit: string;
  readonly codemod: null | string;
  readonly startedAt: string;
}

/**
 * Defines what {@link prepareRefactorSweep} takes: the parsed arguments, the checkout root and the
 * source the scope is resolved from.
 */
export interface RefactorSweepOptions {
  readonly args: RefactorSweepArguments;
  readonly root: string;
  readonly source: ScopeSource;
}

/**
 * Defines what a prepared refactor sweep produced: the run's record and each area's summary.
 */
export interface RefactorSweepResult {
  readonly areas: readonly RefactorAreaSummary[];
  readonly run: RefactorRunRecord;
}

/**
 * Parses the refactor sweep's command-line arguments.
 *
 * @param {readonly string[]} args The arguments after the script's own path.
 *
 * @throws {Error}
 *   If an argument is unknown or follows no flag, a single-valued flag takes other than one value,
 *   `--split` or `--files-per-shard` is not a whole number of at least 1, or `--out` is missing.
 *
 * @returns {RefactorSweepArguments}
 *   The parsed arguments, with `--split` defaulting to 1 and `--files-per-shard` to 8.
 */
export const refactorSweepArgumentsOf = (args: readonly string[]): RefactorSweepArguments => {
  const flags = sweepArgumentsOf(args, ExtraFlags);
  return {
    ...flags.common(),
    codemod: flags.single('codemod'),
    filesPerShard: flags.count('filesPerShard', DefaultFilesPerShard),
  };
};

const chunksOf = (files: readonly string[], size: number): string[][] => {
  const chunks: string[][] = [];
  for (let start = 0; start < files.length; start += size) {
    chunks.push(files.slice(start, start + size));
  }
  return chunks;
};

const roleChunksOf = (
  files: readonly string[],
  size: number,
): { files: string[]; role: ShardRole }[] => {
  const roles: readonly ShardRole[] = ['source', 'spec'];
  return roles.flatMap(role =>
    chunksOf(
      files.filter(file => roleOf(file) === role),
      size,
    ).map(chunk => ({ files: chunk, role })),
  );
};

class RefactorSweep extends Sweep<string, RefactorBriefShard, RefactorAreaSummary> {
  public get run(): RefactorRunRecord {
    this.recorded ??= {
      baseCommit: git(['rev-parse', 'HEAD'], { cwd: this.options.root }).trim(),
      codemod: this.options.args.codemod ?? null,
      startedAt: new Date().toISOString(),
    };
    return this.recorded;
  }
  protected readonly kind = SweepKind.Code;
  private readonly options: RefactorSweepOptions;
  private recorded: RefactorRunRecord | undefined;

  public constructor(options: RefactorSweepOptions) {
    super(options.args, options.source);
    this.options = options;
  }

  protected override readonly afterScope = (): void => {
    mkdirSync(this.outDir, { recursive: true });
    writeFileSync(join(this.outDir, RunName), `${JSON.stringify(this.run, null, 2)}\n`);
    if (this.options.args.codemod !== undefined) {
      execFileSync('node', [resolve(this.options.args.codemod), this.options.root], {
        cwd: this.options.root,
        stdio: 'inherit',
      });
      writeFileSync(
        join(this.outDir, DiffStatName),
        git(['diff', '--stat'], { cwd: this.options.root }),
      );
    }
  };

  protected briefFieldsOf(): Readonly<Record<string, unknown>> {
    return { baseCommit: this.run.baseCommit };
  }

  protected itemsOf(area: ScopeArea): string[] {
    return [...area.files];
  }

  protected shardsOf(items: string[]): SweepShard<string>[] {
    return roleChunksOf(items, this.options.args.filesPerShard).map((chunk, position) => ({
      files: chunk.files,
      index: position + 1,
      items: chunk.files,
      role: chunk.role,
    }));
  }

  protected summaryOf(
    area: ScopeArea,
    items: string[],
    briefPath: string,
    shards: RefactorBriefShard[],
  ): RefactorAreaSummary {
    return { briefPath, files: items.length, name: area.name, shards };
  }

  protected writeBriefShard(dir: string, shard: SweepShard<string>): RefactorBriefShard {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'files.txt'), shard.files.map(file => `${file}\n`).join(''));
    return { dir, files: shard.files, role: shard.role };
  }
}

/**
 * Prepares a refactor sweep: resolves the scope, records the run's base commit, runs the codemod
 * where one is given, and writes each area's shards and brief under the output directory.
 */
export const prepareRefactorSweep = (options: RefactorSweepOptions): RefactorSweepResult => {
  const sweep = new RefactorSweep(options);
  return { areas: sweep.prepare(), run: sweep.run };
};

/**
 * Builds the lines the sweep prints: the base commit, the totals, one line per area, and the steps
 * the session runs next.
 */
export const refactorSweepSummaryOf = ({ areas, run }: RefactorSweepResult): string[] => [
  `base commit: ${run.baseCommit}`,
  `areas: ${String(areas.length)}`,
  `files: ${String(areas.reduce((total, area) => total + area.files, 0))}`,
  ...areas.map(
    area =>
      `${area.name}: ${String(area.files)} files, ${String(area.shards.length)} shards ` +
      `(${area.briefPath})`,
  ),
  CircleBackNote,
];

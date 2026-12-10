import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import { z } from 'zod';
import type { ParsedArgumentsOf } from '@larder/node-lib/cli';
import { Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { loadWorkspaceLintConfig } from '@tooling/eslint/dev/configs';
import { requiresProgram } from '@tooling/eslint/dev/rule-meta';
import { toTierConfig } from '@tooling/eslint/dev/tier-config';
import { mergeBase } from '@tooling/github/git/changes';
import { filesAtRevisions } from '@tooling/github/git/revisions';
import { git } from '@tooling/github/git/runner';
import { FileNotFoundError } from '@tooling/lib/errors';
import { LocalVerifyingCache } from '@tooling/monorepo/config/local-verifying';
import { Paths } from '@tooling/monorepo/config/paths';
import { WorkspaceId } from '@tooling/monorepo/config/workspaces';
import type { IBranchChange, IRepository } from '@tooling/monorepo/model';
import { isExemptFromChangedLines, Repository } from '@tooling/monorepo/model';

import type { ClassifiedMessage, LintMessage, MessageKind } from './findings.mts';
import type { Linter } from 'eslint';

import {
  branchChangeOf,
  trackedBranchChangeOf,
  writeChangedLinesDocument,
} from '../../branch-change.mts';

import {
  classifyAgainstBaseline,
  IsBlockingKind,
  KindLabels,
  unspentOccurrencesOf,
  verdictsOf,
} from './findings.mts';

const CommandName = 'lint-delta';

const LintDeltaCommand = Command.named(CommandName)
  .argument('[files...]', 'the repository-relative files to lint')
  .option('--base <ref>', 'the fork point the change is measured from')
  .option('--baseline', "print the fork point's report for the files as JSON instead")
  .option('--changed-lines <file>', "also write the change's blocking lines as JSON")
  .option('--cwd <dir>', 'the workspace directory whose ESLint configuration lints the files')
  .option('--exact', 'lint without the ESLint cache')
  .option('--fix', 'apply every fix ESLint has and report what is left')
  .option('--program-free', 'lint with only the rules that need no type program')
  .option('--renamed <json>', "a JSON map of each moved file's head path to its base path")
  .option('--report <file>', "also write each file's verdict as JSON")
  .option('--results <eslint-json>', 'read a saved ESLint JSON report instead of linting')
  .option('--verbose', 'also print the pre-existing warnings');

type Options = ParsedArgumentsOf<typeof LintDeltaCommand>['options'];

interface LintRun {
  readonly base: string;
  readonly directory: string;
  readonly files: readonly string[];
  readonly options: Options;
  readonly repository: IRepository;
}

/**
 * Describes one file's report, as ESLint returns it.
 */
interface LintResult {
  readonly filePath: string;
  readonly messages: readonly LintMessage[];
}

/**
 * Defines the ESLint calls this script makes of an instance, which is all it needs of one.
 */
interface EslintInstance {
  readonly getRulesMetaForResults: (results: readonly LintResult[]) => Record<string, unknown>;
  readonly lintFiles: (patterns: readonly string[]) => Promise<LintResult[]>;
  readonly lintText: (
    text: string,
    options: { filePath: string; warnIgnored: boolean },
  ) => Promise<LintResult[]>;
}

/**
 * Defines the ESLint class, as far as this script constructs it and writes its fixes.
 */
interface EslintClass {
  new (options: Record<string, unknown>): EslintInstance;
  readonly outputFixes: (results: readonly LintResult[]) => Promise<void>;
}

/**
 * Defines the fork-point report: each file's messages as `ruleId:line` keys.
 */
const BaselineSchema = z.record(z.string(), z.array(z.string()));

const RenamedSchema = z.record(z.string(), z.string());

/**
 * Defines where the `ESLint` class sits in the resolved module, which differs by how it was built.
 */
const EslintModuleSchema = z.object({
  default: z.object({ ESLint: z.unknown().optional() }).optional(),
  ESLint: z.unknown().optional(),
});

/**
 * Digests every tracked TypeScript project in the repository, by path and content.
 *
 * ESLint's cache keys an entry on the file's content and on its own configuration, and on nothing
 * else. A type-aware result also depends on the project the file resolves through, which ESLint
 * never hashes, so adding, moving or re-scoping a tsconfig leaves entries that keep reporting a
 * file as outside every project long after one covers it. Keying the cache's location on this makes
 * such a change start a fresh cache, while an ordinary edit reuses the one beside it.
 *
 * @returns {string} A digest of the tracked projects, short enough to name a directory.
 */
const projectDigest = (root: string): string =>
  createHash('sha256')
    .update(git(['ls-files', '-s', '--', '*tsconfig*.json'], { cwd: root }))
    .digest('hex')
    .slice(0, 12);

/**
 * Returns where the working-tree pass keeps its result cache, one file per linted directory.
 *
 * The cache sits under the skill's own state rather than beside the workspace, so a cache the skill
 * wrote is never mistaken for the one `eslint:cached` keeps and a stale one is cleared with the
 * rest of the ledger. The name is the directory with its separators flattened, because two
 * workspaces linted in one run would otherwise share a file and evict each other's entries.
 *
 * @param {LintRun} run The invocation, whose directory is the one being linted, absolute.
 *
 * @returns {string} The cache file's absolute path.
 */
const cacheLocationFor = ({ directory, repository }: LintRun): string =>
  join(
    repository.root,
    LocalVerifyingCache.eslintCache,
    `${relative(repository.root, directory) || 'root'}`.split(sep).join('_'),
    projectDigest(repository.root),
  );

/**
 * Loads the ESLint class from the copy of ESLint the linted directory resolves.
 *
 * Importing it from the skill's own location would resolve whatever the main checkout hoists, which
 * is not necessarily the version the workspace's configuration was written against. The module is
 * resolved at runtime from another directory's `node_modules`, so no declaration for it is in
 * scope: the export is checked to be constructible and then held to {@link EslintClass}, the calls
 * made of it.
 */
const loadEslint = async ({ directory, repository }: LintRun): Promise<EslintClass> => {
  const owner = repository.findWorkspace({ path: directory }) ?? repository;
  const eslintModule: unknown = await import(pathToFileURL(owner.moduleOf('eslint')).href);
  const parsed = EslintModuleSchema.safeParse(eslintModule);
  const eslintClass = parsed.success
    ? (parsed.data.ESLint ?? parsed.data.default?.ESLint)
    : undefined;
  if (typeof eslintClass !== 'function') {
    throw new TypeError(`The eslint resolved from ${directory} exports no ESLint class.`);
  }
  return eslintClass as EslintClass;
};

/**
 * Loads the linted directory's configuration reduced to the rules that need no type program, the
 * tier the check runner runs at `Stop`.
 *
 * @throws {Error}
 *   If the configuration fails to load, or the directory holds no `eslint.config.mjs`.
 */
const programFreeConfig = async (directory: string): Promise<Linter.Config[]> => {
  const loaded = await loadWorkspaceLintConfig(directory);
  switch (loaded.status) {
    case 'failed':
      throw loaded.error;
    case 'loaded':
      return toTierConfig(loaded.config, 'program-free');
    case 'none':
      throw new Error(`No eslint.config.mjs exists in ${directory}.`);
  }
};

/**
 * Defines how {@link createEslint} constructs an instance.
 */
interface CreateEslintOptions {
  /**
   * Whether ESLint applies its fixes.
   */
  readonly shouldFix: boolean;
}

/**
 * Constructs an ESLint instance over the linted directory.
 *
 * ESLint keys a cache entry on the file's own text and the configuration, and on nothing else. A
 * type-aware rule reads types out of the files it imports, so an entry can outlive an edit to one
 * of them, and that reuse is the same mechanism that makes a fix loop cheap, which is why the
 * default keeps it and `--exact` turns it off for a run whose answer has to be exact rather than
 * fast.
 *
 * The cache pays off across runs rather than within one, and it does nothing for the baseline pass,
 * which reaches ESLint through `lintText` where there is no file on disk to key an entry on. The
 * program-free tier keeps a cache of its own, because ESLint discards a whole cache when the
 * configuration it was written under changes, and alternating the two tiers over one cache would
 * discard it on every run.
 *
 * @param {LintRun} run The invocation, whose directory and flags configure the instance.
 * @param {CreateEslintOptions} options Whether ESLint applies its fixes.
 *
 * @returns {Promise<EslintInstance>} The instance.
 */
const createEslint = async (
  run: LintRun,
  { shouldFix }: CreateEslintOptions,
): Promise<EslintInstance> => {
  const { directory, options } = run;
  const ESLint = await loadEslint(run);
  const programFree = options.programFree === true;
  return new ESLint({
    cache: options.exact !== true,
    cacheLocation: `${cacheLocationFor(run)}${programFree ? '-program-free' : ''}`,
    cacheStrategy: 'content',
    cwd: directory,
    errorOnUnmatchedPattern: false,
    fix: shouldFix,
    warnIgnored: false,
    ...(programFree
      ? { overrideConfig: await programFreeConfig(directory), overrideConfigFile: true }
      : {}),
  });
};

/**
 * Lints each file's fork-point text, read at the path the file had at the fork point, and prints
 * the reports as JSON keyed by the file's head path.
 *
 * The baseline pass runs in its own process because typescript-eslint's project service caches the
 * text of every file it has opened, so linting the fork-point text in the process that linted the
 * working tree would read one version through the other.
 */
const lintBaseline = async (run: LintRun): Promise<void> => {
  const eslint = await createEslint(run, { shouldFix: false });
  const baseline: Record<string, string[]> = {};
  const renamed = RenamedSchema.parse(JSON.parse(run.options.renamed ?? '{}'));

  const texts = filesAtRevisions(
    run.repository.root,
    run.files.map(path => ({ path: renamed[path] ?? path, revision: run.base })),
  );

  for (const [index, { content, path: basePath }] of texts.entries()) {
    const path = run.files[index] ?? basePath;
    if (content === null) {
      throw new Error(`${basePath} is not at the fork point ${run.base}, so it has no baseline.`);
    }

    const reports = await eslint.lintText(content, {
      filePath: join(run.repository.root, path),
      warnIgnored: false,
    });

    const report = reports.at(0);
    baseline[path] = (report?.messages ?? []).map(message => `${message.ruleId}:${message.line}`);
  }
  process.stdout.write(JSON.stringify(baseline));
};

const writeChangedLines = (path: string | undefined, change: IBranchChange): void => {
  if (path === undefined) {
    return;
  }
  writeChangedLinesDocument(path, change);
};

/**
 * Builds the `--renamed` argument that gives the fork-point pass each moved file's base path, or no
 * argument where no file moved.
 *
 * The pairs travel as JSON because a file path may hold `=`, which would split a `head=base` pair
 * in the wrong place.
 */
const renamedArgumentsOf = (files: readonly string[], change: IBranchChange): string[] => {
  const renamed = Object.fromEntries(
    files.flatMap(file => {
      const basePath = change.file(file)?.basePath ?? null;
      return basePath === null || basePath === file ? [] : [[file, basePath] as const];
    }),
  );
  return Object.keys(renamed).length === 0 ? [] : ['--renamed', JSON.stringify(renamed)];
};

const readBaseline = (
  { base, options, repository }: LintRun,
  files: readonly string[],
  change: IBranchChange,
): Record<string, string[]> => {
  const result = spawnSync(
    process.execPath,
    [
      repository.resolve(Paths.workspaces[WorkspaceId.ToolingAgents].scripts['lint-delta'].path),
      '--baseline',
      '--base',
      base,
      '--cwd',
      options.cwd ?? '.',
      ...(options.programFree === true ? ['--program-free'] : []),
      ...renamedArgumentsOf(files, change),
      '--',
      ...files,
    ],
    { cwd: repository.root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );

  if (result.status !== 0) {
    throw new Error(`the fork-point lint failed: ${result.stderr}`);
  }
  return BaselineSchema.parse(JSON.parse(result.stdout));
};

const kindOfMessage = (message: LintMessage, file: string, change: IBranchChange): MessageKind => {
  if (message.severity === 2) {
    return 'error';
  }
  if (isExemptFromChangedLines(message.ruleId)) {
    return 'exempt';
  }
  return change.kindOf(file, message.line);
};

const lintWorkingTree = async (run: LintRun): Promise<number> => {
  const { files, options } = run;
  const eslintClass = await loadEslint(run);
  const eslint = await createEslint(run, { shouldFix: options.fix === true });
  const results = await eslint.lintFiles(files.map(file => join(run.repository.root, file)));
  if (options.fix === true) {
    await eslintClass.outputFixes(results);
  }
  const rulesMeta = eslint.getRulesMetaForResults(results);
  const change = branchChangeOf(run.repository, run.base, files);
  writeChangedLines(options.changedLines, change);

  const messages = results.flatMap(result => {
    const file = relative(run.repository.root, result.filePath);
    const fileChange = change.file(file);
    return result.messages.map((message): ClassifiedMessage => {
      const layoutRun = fileChange?.layoutRunAt(message.line) ?? null;
      return {
        ...message,
        baseLine: fileChange?.baseLineOf(message.line) ?? null,
        baseRange:
          layoutRun === null ? null : { count: layoutRun.baseCount, start: layoutRun.baseStart },
        file,
        kind: kindOfMessage(message, file, change),
      };
    });
  });

  const settleable = messages.filter(
    message => message.kind === 'untouched' || message.kind === 'layout-only',
  );

  const remaining = unspentOccurrencesOf(
    settleable.length === 0
      ? {}
      : readBaseline(run, [...new Set(settleable.map(message => message.file))], change),
  );

  const classified = classifyAgainstBaseline(messages, remaining);
  const blocking = classified.filter(message => IsBlockingKind[message.kind]);
  const preExisting = classified.filter(message => message.kind === 'pre-existing');
  const exempt = classified.filter(message => message.kind === 'exempt');
  for (const message of options.verbose ? classified : blocking) {
    stdout.write(
      `${message.file}:${message.line ?? 0}:${message.column ?? 0}  ${KindLabels[message.kind]}  ` +
        `${message.ruleId ?? 'eslint'}  ${message.message}`,
    );
  }
  stdout.write(
    `lint-delta: ${files.length} file(s) · ${blocking.length} blocking · ` +
      `${preExisting.length} pre-existing warning(s) on untouched lines · ` +
      `${exempt.length} exempt warning(s)`,
  );
  if (options.report !== undefined) {
    writeFileSync(
      options.report,
      JSON.stringify(
        verdictsOf(files, classified, ruleId =>
          ruleId === null ? false : requiresProgram(rulesMeta[ruleId]),
        ),
      ),
    );
  }
  return blocking.length > 0 ? 1 : 0;
};

interface ReportCheck {
  /**
   * The file the change's blocking lines are written to, or undefined to write none.
   */
  readonly changedLines: string | undefined;
  /**
   * The ref whose merge base with `HEAD` is the change's base.
   */
  readonly ref: string;
  /**
   * The path of the saved ESLint JSON report.
   */
  readonly results: string;
}

const checkReport = (
  repository: IRepository,
  { changedLines, ref, results }: ReportCheck,
): number => {
  const base = mergeBase(repository.root, ref);
  if (base === null) {
    stdout.error(`lint-delta: ${ref} shares no history with HEAD, so there is no base.`);
    return 2;
  }
  const read = repository.readLintReport(results);
  if (read.error instanceof FileNotFoundError) {
    stdout.write(`lint-delta: no ESLint report at ${results}; ESLint stopped before writing it.`);
    return 0;
  }
  if (read.error !== undefined) {
    stdout.error(`lint-delta: ${read.error.message}`);
    return 2;
  }
  const change = trackedBranchChangeOf(repository, {
    base,
    files: read.data.warnings.map(warning => warning.file),
  });
  writeChangedLines(changedLines, change);
  const blocking = read.data.blockingWarnings(change);
  for (const warning of blocking) {
    stdout.write(
      `${warning.file}:${warning.line}:${warning.column}  ${warning.ruleId ?? 'eslint'}  ` +
        warning.message,
    );
  }
  stdout.write(`lint-delta: ${blocking.length} blocking warning(s) on lines changed since ${base}`);
  return blocking.length > 0 ? 1 : 0;
};

/**
 * Fails a change only on the lint findings it introduced, judged in one of two modes:
 *
 * 1. **Linting the named files**: every error fails, as do every warning on a line whose tokens the
 *    change altered and every warning on any other line that the fork point did not already
 *    report. A line the change only re-laid out is judged against the fork-point warnings of the
 *    lines it replaced.
 * 2. **Reading a saved ESLint report**: only a warning on a line the change touched fails, and a
 *    warning on a line only re-laid out, or untouched, never does.
 *
 * In both modes a warning from a rule exempt from failing on a changed line never fails the run,
 * and linting the named files counts it in the summary line as exempt.
 *
 * Arguments:
 * - `--base <sha|ref>`: the fork point the change is measured from; required. With `--results` it
 *   is a ref, such as `origin/main`, whose merge base with `HEAD` is the fork point.
 * - `-- <files...>`: the repository-relative files to lint; at least one is required unless
 *   `--results` is given.
 * - `--results <eslint-json>`: reads a saved ESLint JSON report instead of linting, and skips the
 *   fork-point pass.
 * - `--changed-lines <file>`: also writes the change's blocking lines as JSON, the base commit and,
 *   per repository-relative file, its inclusive line ranges or `all`, for the ESLint formatter.
 * - `--renamed <json>`: with `--baseline`, a map of each moved file's head path to its base path;
 *   the script passes it to itself.
 * - `--cwd <dir>`: the workspace directory whose ESLint configuration lints the files.
 * - `--exact`: lints without the ESLint cache.
 * - `--fix`: applies every fix ESLint has and reports what is left.
 * - `--program-free`: lints with only the rules that need no type program, the tier the check
 *   runner runs at `Stop`.
 * - `--report <file>`: also writes each file's verdict as JSON, for the local-verifying ledger.
 * - `--verbose`: also prints the pre-existing warnings, which never fail the run.
 * - `--help`: prints the help text and exits 0 without linting.
 * - `--baseline`: prints the fork point's report for the files as JSON instead; the script runs
 *   itself this way to settle warnings on untouched lines.
 *
 * @param {readonly string[]} argv The arguments after the script's path.
 * @param {string} root The checkout the files are linted in.
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts \
 *   --base 994428cf6 --cwd services/api -- services/api/src/main.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts \
 *   --base 994428cf6 --exact --verbose -- services/api/src/main.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts \
 *   --base 994428cf6 --cwd services/api --fix --program-free \
 *   --report .cache/local-verifying/verdicts.json -- services/api/src/main.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts \
 *   --baseline --base 994428cf6 -- services/api/src/main.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts \
 *   --base origin/main --results eslint-report.json
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts \
 *   --base 994428cf6 --changed-lines .cache/changed-lines.json -- services/api/src/main.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts \
 *   --baseline --base 994428cf6 \
 *   --renamed '{"services/api/src/new.ts":"services/api/src/old.ts"}' -- services/api/src/new.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/lint-delta/exec.mts --help
 *
 * @returns {Promise<number>} The exit code.
 */
export const runLintDelta = async (argv: readonly string[], root: string): Promise<number> => {
  const { data, error } = LintDeltaCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (
    data.options.base === undefined ||
    (data.options.results === undefined && data.positionals[0].length === 0)
  ) {
    stdout.error(
      'usage: lint-delta/exec.mts --base <sha> [--changed-lines <file>] [--cwd <dir>] [--fix] ' +
        '[--program-free] [--report <file>] [--verbose] -- <files...>\n' +
        '       lint-delta/exec.mts --base <ref> --results <eslint-json> [--changed-lines <file>]',
    );
    return 2;
  }

  if (data.options.results !== undefined) {
    return checkReport(Repository.at(root), {
      changedLines: data.options.changedLines,
      ref: data.options.base,
      results: data.options.results,
    });
  }

  const run: LintRun = {
    base: data.options.base,
    directory: join(root, data.options.cwd ?? '.'),
    files: data.positionals[0],
    options: data.options,
    repository: Repository.at(root),
  };

  if (data.options.baseline === true) {
    await lintBaseline(run);
    return 0;
  }
  return lintWorkingTree(run);
};

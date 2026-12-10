import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { collectedValues, Command, exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import type { RevisionPath } from '@tooling/github/git';
import { fileAtRevision, git, linesOf, snapshotTree } from '@tooling/github/git';
import type { ChangeLookup, IRepository, IWorkspace } from '@tooling/monorepo/model';
import {
  PriorSuiteRun,
  Repository,
  SpecSelection,
  SpecSkippable,
  SuiteChange,
} from '@tooling/monorepo/model';
import { specFilesRunnerArgs, vitestRelatablePathsOf } from '@tooling/testing/vitest/related-args';

import type { TestCheck, TestReportQuery } from '../../failed-specs.mts';

import { ranSpecsOf, testCheckIn, testReporterOf } from '../../failed-specs.mts';
import { TestRunScope } from '../../schemas.mts';
import { commandScopeKeyOf } from '../../test-commands.mts';

import { ImportGraph } from './import-closure.mts';
import {
  recordSpecRun,
  runDependentSpecs,
  runRelated,
  runWholeSuite,
  specSelectionOf,
  writeScopeOf,
} from './vitest-runs.mts';

const CommandName = 'coverage-delta';

const CoverageDeltaCommand = Command.named(CommandName)
  .argument('[files...]', 'the changed files whose related specs run')
  .option('--base <sha>', 'the commit the change is measured against')
  .option('--cwd <dir>', 'the directory the workspace runs in')
  .option('--workspace <name>', 'the workspace whose specs run')
  .option('--dependency', 'the files belong to libraries the workspace depends on')
  .option(
    '--dependency-file <file>',
    'a changed file of a library the workspace depends on, repeatable',
    collectedValues,
  )
  .option(
    '--spec <file>',
    'a spec file to run in place of the related specs, with no coverage, repeatable',
    collectedValues,
  );

const textAt = (root: string, { path, revision }: RevisionPath): null | string =>
  fileAtRevision(root, revision, path);

const changeLookupAt = (revision: string, graph: ImportGraph): ChangeLookup => ({
  existedAtBase: path => textAt(graph.root, { path, revision }) !== null,
  exists: path => existsSync(join(graph.root, path)),
  files: () => graph.files(),
  reachOf: starts => graph.reachOf(starts),
  sourcesImportedBy: spec => graph.sourcesImportedBy(spec, { base: revision }),
  specs: () => graph.specs(),
  text: path =>
    existsSync(join(graph.root, path)) ? readFileSync(join(graph.root, path), 'utf8') : null,
  textAtBase: path => textAt(graph.root, { path, revision }),
  workspace: graph.owner,
});

const pathsChangedSince = (root: string, tree: string): null | string[] => {
  const current = snapshotTree(root);
  try {
    return linesOf(
      git(['diff-tree', '-r', '--no-renames', '--name-only', tree, current], { cwd: root }),
    );
  } catch (error) {
    stdout.warn(
      `note: the tree ${tree} a recorded run saw is gone, so the rerun is not narrowed from it`,
      { cause: error },
    );
    return null;
  }
};

interface PriorChange {
  readonly changed: readonly string[];
  readonly prior: PriorSuiteRun;
  readonly report: TestReportQuery;
}

interface PriorChangeQuery {
  readonly graph: ImportGraph;
  readonly owner: IWorkspace;
}

const priorChangeOf = (
  check: TestCheck,
  { graph, owner }: PriorChangeQuery,
): null | PriorChange => {
  const prior = PriorSuiteRun.of(check.prior, {
    exists: path => existsSync(join(graph.root, path)),
    isSameScope: command => commandScopeKeyOf(command) === commandScopeKeyOf(check.command),
  });

  if (prior === null) {
    return null;
  }

  const changed = pathsChangedSince(graph.root, prior.tree);
  return changed === null
    ? null
    : {
        changed: changed.filter(path => owner.contains(path)),
        prior,
        report: { id: check.id, root: graph.root },
      };
};

interface NamedSpecRun {
  readonly check: TestCheck;
  readonly cwd: string;
  readonly repository: IRepository;
  readonly specs: readonly string[];
  readonly workspace: string;
}

interface NamedSpecsExitCodeOfOptions {
  readonly check: TestCheck;
  readonly root: string;
  readonly specs: readonly string[];
  readonly status: null | number;
}

/**
 * Records a named-spec run's narrow scope and settles its exit code from its status and its report,
 * failing the run for any named spec whose report shows no test that passed or failed.
 *
 * Vitest runs nothing for a file outside its include globs, and lists a file whose tests are all
 * skipped or todo, yet exits 0 for either while another named spec runs. It fails a run that finds
 * no test at all only where `passWithNoTests` is unset, so the exit status alone cannot show that a
 * named spec ran.
 */
export const namedSpecsExitCodeOf = ({
  check,
  root,
  specs,
  status,
}: NamedSpecsExitCodeOfOptions): number => {
  const report = { id: check.id, root };
  const exitCode = status ?? 1;
  writeScopeOf(check, TestRunScope.Narrow, root);
  const ran = new Set(ranSpecsOf(report) ?? []);
  const missing = specs.filter(spec => !ran.has(spec));
  if (missing.length === 0) {
    return exitCode;
  }
  stdout.error(`coverage-delta: the run's report lists no test that ran for ${missing.join(', ')}`);
  return exitCode === 0 ? 1 : exitCode;
};

const runNamedSpecs = ({ check, cwd, repository, specs, workspace }: NamedSpecRun): number => {
  const directory = resolve(repository.root, cwd);
  const owner = repository.findWorkspace({ path: directory });
  if (owner?.name !== workspace) {
    stdout.error(
      `coverage-delta: ${cwd} is not the directory of ${workspace}, so its specs cannot run there`,
    );
    return 2;
  }
  if (!owner.hasVitest) {
    stdout.error(
      `coverage-delta: ${workspace}'s test:cov does not run vitest, so it cannot run named specs`,
    );
    return 2;
  }
  const report = { id: check.id, root: repository.root };
  stdout.write(
    `coverage-delta: ${workspace} · ${specs.length} named spec file(s) · no coverage measured`,
  );
  const { args } = testReporterOf(report);
  const session = { check, owner, repository };
  const selection = specSelectionOf(session, {
    scope: [],
    selects: () => false,
    skippable: SpecSkippable.None,
    specs,
  });
  const { status } = spawnSync(
    process.execPath,
    [
      owner.binaryOf('vitest'),
      ...specFilesRunnerArgs({ files: specs, root: repository.root }),
      ...args,
    ],
    { cwd: directory, stdio: 'inherit' },
  );
  recordSpecRun(selection, { gaps: null, session });
  return namedSpecsExitCodeOf({ check, root: repository.root, specs, status });
};

interface Invocation {
  readonly base: string;
  readonly check: null | TestCheck;
  readonly cwd: string | undefined;
  readonly dependency: boolean;
  readonly dependencyFiles: readonly string[];
  readonly files: readonly string[];
  readonly repository: IRepository;
  readonly workspace: string;
}

const main = ({
  base,
  check,
  cwd,
  dependency,
  dependencyFiles,
  files,
  repository,
  workspace,
}: Invocation): number => {
  const directory = resolve(repository.root, cwd ?? '.');
  const owner = repository.findWorkspace({ path: directory });
  if (!owner?.hasVitest) {
    stdout.write(
      `coverage-delta: running ${workspace}'s whole test:cov, which does not run vitest`,
    );
    const args = ['workspace', workspace, 'test:cov'];
    return spawnSync('yarn', args, { cwd: repository.root, stdio: 'inherit' }).status ?? 1;
  }

  const session = {
    check,
    directory,
    owner,
    reporter: check === null ? [] : testReporterOf({ id: check.id, root: repository.root }).args,
    repository,
    workspace,
  };

  const graph = new ImportGraph({ options: owner.compilerOptions, owner, root: repository.root });
  if (dependency) {
    writeScopeOf(check, TestRunScope.Narrow, repository.root);
    return runDependentSpecs(session, { files, graph });
  }
  const change = SuiteChange.of(files, changeLookupAt(base, graph));
  const since = check === null ? null : priorChangeOf(check, { graph, owner });

  const runWholeBecause = (reason: string): number =>
    runWholeSuite(session, {
      graph,
      reason,
      scope: change.scopedRun.scope,
      skippable: SpecSelection.skippableFor(dependencyFiles),
    });

  const runOptions = { branchScope: change.scopedRun.scope, dependencyFiles, graph };
  if (since === null) {
    if (change.wholeSuiteReason !== null) {
      return runWholeBecause(change.wholeSuiteReason);
    }
    if (change.scopedRun.related.length === 0 && dependencyFiles.length === 0) {
      stdout.write(`coverage-delta: every file the change left in ${workspace} was deleted`);
      writeScopeOf(check, TestRunScope.Narrow, repository.root);
      return 0;
    }
    return runRelated(session, { ...runOptions, narrowing: null, run: change.scopedRun });
  }
  const narrowed = since.prior.narrowedRun(
    { changedSince: since.changed, scope: change.scopedRun.scope },
    changeLookupAt(since.prior.tree, graph),
  );
  if (narrowed.wholeSuiteReason !== null) {
    return runWholeBecause(narrowed.wholeSuiteReason);
  }
  if (vitestRelatablePathsOf([...narrowed.run.related, ...dependencyFiles]).length === 0) {
    if (
      change.wholeSuiteReason !== null &&
      vitestRelatablePathsOf([...change.scopedRun.related, ...dependencyFiles]).length === 0
    ) {
      return runWholeBecause(change.wholeSuiteReason);
    }
    return runRelated(session, { ...runOptions, narrowing: null, run: change.scopedRun });
  }
  return runRelated(session, {
    ...runOptions,
    narrowing: {
      changed: since.changed.length,
      failed: since.prior.failedSpecs.length,
      from: since.prior.at,
      report: since.report,
    },
    run: narrowed.run,
  });
};

/**
 * Runs one workspace's specs related to the changed files, measuring coverage over the sources they
 * reach. Where a scoped run cannot answer, it runs the workspace's whole suite, still measuring
 * coverage over the changed sources alone, and a workspace that does not run Vitest runs its whole
 * `test:cov`.
 *
 * Under `--dependency` the files belong to libraries the workspace depends on, so the run takes the
 * specs related to them and measures no coverage, since nothing in the workspace changed.
 *
 * Each `--dependency-file` names a changed file of such a library beside the workspace's own
 * change. Its related specs join the run, and coverage is still measured over the workspace's own
 * sources alone, because coverage measures the workspace's change rather than the library's.
 *
 * Under `--spec` the run takes the named spec files in place of the related specs and measures no
 * coverage. It needs the test check from the environment and a `--cwd` that is the directory of
 * `--workspace`, and it refuses a workspace that does not run Vitest rather than falling back to
 * the whole suite. It fails unless the run's report shows a test that passed or failed in every
 * named spec, because Vitest's exit status does not show that a named spec ran.
 *
 * @param {readonly string[]} argv The arguments after the script's path.
 * @param {string} root The checkout the workspace is run in.
 * @param {NodeJS.ProcessEnv} [env=process.env]
 *   The environment the check variable is read from, which a spec of the delta passes so it does
 *   not inherit the variable the verifier set.
 *
 * @returns {number}
 *   The exit code: 0 after printing help, 2 for missing or invalid arguments, otherwise the code
 *   the run returns.
 */
export const runCoverageDelta = (
  argv: readonly string[],
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): number => {
  const { data, error } = CoverageDeltaCommand.parseArguments(argv);
  if (error !== undefined) {
    return exitStatusOf(error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  if (data.options.spec !== undefined) {
    if (
      data.options.workspace === undefined ||
      data.options.cwd === undefined ||
      data.options.base !== undefined ||
      data.options.dependency !== undefined ||
      data.options.dependencyFile !== undefined ||
      data.positionals[0].length > 0
    ) {
      stdout.error(
        'usage: coverage-delta/exec.mts --workspace <name> --cwd <dir> --spec <file> ' +
          '[--spec <file>...]',
      );
      return 2;
    }
    const check = testCheckIn(env);
    if (check === null) {
      stdout.error(
        'coverage-delta: named specs run only for a test check local-verifying hands over, ' +
          'whose report is what lists them',
      );
      return 2;
    }
    return runNamedSpecs({
      check,
      cwd: data.options.cwd,
      repository: Repository.at(root),
      specs: data.options.spec,
      workspace: data.options.workspace,
    });
  }
  if (
    data.options.base === undefined ||
    data.options.workspace === undefined ||
    data.positionals[0].length === 0
  ) {
    stdout.error(
      'usage: coverage-delta/exec.mts --base <sha> --workspace <name> --cwd <dir> [--dependency] ' +
        '[--dependency-file <file>...] -- <files...>',
    );
    return 2;
  }
  return main({
    base: data.options.base,
    check: testCheckIn(env),
    cwd: data.options.cwd,
    dependency: data.options.dependency === true,
    dependencyFiles: data.options.dependencyFile ?? [],
    files: data.positionals[0],
    repository: Repository.at(root),
    workspace: data.options.workspace,
  });
};

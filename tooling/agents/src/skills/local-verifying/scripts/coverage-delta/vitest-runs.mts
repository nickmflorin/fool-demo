import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { DateTime } from 'luxon';
import { stdout } from '@larder/node-lib/output/stdout';
import { git, linesOf, snapshotTree } from '@tooling/github/git';
import { filesUnder } from '@tooling/lib/fs';
import type {
  IRepository,
  IWorkspace,
  ScopedRun,
  SpecReach,
  SpecSelectionOptions,
} from '@tooling/monorepo/model';
import {
  Repository,
  SpecFingerprints,
  SpecRecords,
  SpecSelection,
  SpecSkippable,
} from '@tooling/monorepo/model';
import { CoverageScopeVariable } from '@tooling/testing/coverage-scope';
import type { CoverageGap } from '@tooling/testing/istanbul/coverage-report';
import { gapLineOf } from '@tooling/testing/istanbul/coverage-report';
import {
  runnerArgs,
  suiteRunnerArgs,
  vitestRelatablePathsOf,
} from '@tooling/testing/vitest/related-args';

import type { ImportGraph } from './import-closure.mts';
import type { TestCheck, TestReportQuery } from '../../failed-specs.mts';

import {
  clearTestNarrowing,
  failedSpecsOf,
  passedSpecsOf,
  writeCoverageGaps,
  writeTestNarrowing,
  writeTestScope,
} from '../../failed-specs.mts';
import { TestRunScope } from '../../schemas.mts';

import { coverageGapsIn } from './coverage-report.mts';
import { writeRelatedConfig } from './related-config.mts';

export const writeScopeOf = (check: null | TestCheck, scope: TestRunScope, root: string): void => {
  if (check !== null) {
    writeTestScope({ id: check.id, root }, scope);
  }
};

/**
 * Defines what every Vitest run of one invocation shares: the workspace, the test check and the
 * reporter arguments.
 */
interface VitestSession {
  readonly check: null | TestCheck;
  readonly directory: string;
  readonly owner: IWorkspace;
  readonly reporter: readonly string[];
  readonly repository: IRepository;
  readonly workspace: string;
}

/**
 * Defines what {@link runVitest} runs and which sources it measures.
 */
interface RunVitestOptions {
  /**
   * The arguments after the runner's executable, given the directory coverage is written into, or
   * null where nothing is measured.
   */
  readonly argsOf: (reports: null | string) => readonly string[];
  /**
   * The repository-relative sources coverage is measured over, empty where nothing is measured.
   */
  readonly scope: readonly string[];
}

/**
 * Defines what one Vitest run settles.
 */
interface VitestOutcome {
  /**
   * The coverage gaps the run's report shows, or null where the run wrote no report.
   */
  readonly gaps: null | readonly CoverageGap[];
  /**
   * The run's exit code, nonzero where coverage falls short of the bar.
   */
  readonly status: number;
}

const runVitest = (
  { check, directory, owner, reporter, repository }: VitestSession,
  { argsOf, scope }: RunVitestOptions,
): VitestOutcome => {
  const reports = scope.length === 0 ? null : mkdtempSync(join(tmpdir(), 'coverage-delta-'));
  const scoped = scope.map(path => join(repository.root, path)).join('\n');
  try {
    const { status } = spawnSync(
      process.execPath,
      [owner.binaryOf('vitest'), ...argsOf(reports), ...reporter],
      {
        cwd: directory,
        env: reports === null ? process.env : { ...process.env, [CoverageScopeVariable]: scoped },
        stdio: 'inherit',
      },
    );
    const exitCode = status ?? 1;
    const reportPath = reports === null ? null : join(reports, 'coverage-final.json');
    const gaps =
      reportPath === null || !existsSync(reportPath)
        ? null
        : coverageGapsIn({ reportPath, root: repository.root });
    if (gaps === null || gaps.length === 0) {
      return { gaps, status: exitCode };
    }
    const report = check === null ? null : { id: check.id, root: repository.root };
    if (report !== null && (exitCode === 0 || (failedSpecsOf(report) ?? []).length > 0)) {
      const paths = gaps.map(entry => entry.path);
      writeCoverageGaps(report, paths);
    }
    stdout.write(['coverage-delta: below the bar —', ...gaps.map(gapLineOf)].join('\n'));
    return { gaps, status: exitCode === 0 ? 1 : exitCode };
  } finally {
    if (reports !== null) {
      rmSync(reports, { force: true, recursive: true });
    }
  }
};

/**
 * Defines why {@link runWholeSuite} runs a workspace's whole suite, which sources it measures and
 * which specs it may skip.
 */
interface RunWholeSuiteOptions {
  readonly graph: ImportGraph;
  /**
   * The clause the run's announcement gives for running the whole suite.
   */
  readonly reason: string;
  /**
   * The repository-relative sources coverage is measured over.
   */
  readonly scope: readonly string[];
  /**
   * The reaches whose spec the run may skip where the spec's recorded pass still holds.
   */
  readonly skippable: ReadonlySet<SpecReach>;
}

const everySpec: SpecSelectionOptions['selects'] = () => true;

type SpecSession = Pick<VitestSession, 'check' | 'owner' | 'repository'>;

type SpecSelectionRun = Pick<SpecSelectionOptions, 'scope' | 'selects' | 'skippable' | 'specs'>;

interface RecordSpecRunOptions {
  readonly gaps: null | readonly CoverageGap[];
  readonly session: SpecSession;
}

const reachedBy =
  (files: readonly string[]): SpecSelectionOptions['selects'] =>
  ({ closure, path }) =>
    files.some(file => file === path || closure.has(file));

const fingerprintsOf = ({ owner, repository }: SpecSession): SpecFingerprints => {
  const { root } = repository;
  const fileOf = (path: string): string => join(root, path);
  return SpecFingerprints.of({
    imports: Repository.at(root, { cwd: root }).imports,
    lookup: {
      buildOutputsOf: directory =>
        filesUnder(fileOf(join(directory, 'dist'))).map(path => relative(root, path)),
      bytes: path => (existsSync(fileOf(path)) ? readFileSync(fileOf(path)) : null),
      exists: path => existsSync(fileOf(path)),
      files: () => linesOf(git(['ls-files', '-co', '--exclude-standard'], { cwd: root })),
      text: path => (existsSync(fileOf(path)) ? readFileSync(fileOf(path), 'utf8') : null),
      tree: () => snapshotTree(root),
    },
    owner,
    runtime: process.version,
    workspaces: repository,
  });
};

/**
 * Builds the selection of the specs one run may skip by their recorded passes, or null where the
 * run has no test check to record it under.
 */
export const specSelectionOf = (
  session: SpecSession,
  run: SpecSelectionRun,
): null | SpecSelection =>
  session.check === null
    ? null
    : SpecSelection.of({
        ...run,
        fingerprints: fingerprintsOf(session),
        records: SpecRecords.at({ root: session.repository.root }),
      });

/**
 * Records a finished run's passes, failures and coverage gaps against the selection it ran under.
 */
export const recordSpecRun = (
  selection: null | SpecSelection,
  { gaps, session }: RecordSpecRunOptions,
): void => {
  if (selection === null || session.check === null) {
    return;
  }
  const report = { id: session.check.id, root: session.repository.root };
  selection.record({
    after: fingerprintsOf(session),
    at: DateTime.utc().toISO(),
    failed: failedSpecsOf(report) ?? [],
    gaps: gaps?.map(entry => entry.path) ?? null,
    passed: passedSpecsOf(report) ?? [],
  });
};

const excludedOf = (
  { directory, repository }: Pick<VitestSession, 'directory' | 'repository'>,
  selection: null | SpecSelection,
): string[] =>
  selection?.skipped.map(spec => relative(directory, join(repository.root, spec))) ?? [];

const skippedNoteOf = (selection: null | SpecSelection): string =>
  selection === null || selection.skipped.length === 0
    ? ''
    : ` · ${selection.skipped.length} spec(s) skipped by the cache`;

/**
 * Runs a workspace's whole suite of unit specs, leaving out the specs whose recorded pass holds.
 *
 * Nothing runs where every spec's recorded pass holds and no source is left to measure. Otherwise
 * coverage is measured over only those of the given sources whose recorded coverage cannot be
 * reused. The `skippable` option takes a member of {@link SpecSkippable}.
 */
export const runWholeSuite = (
  session: VitestSession,
  { graph, reason, scope, skippable }: RunWholeSuiteOptions,
): number => {
  const selection = specSelectionOf(session, {
    scope,
    selects: everySpec,
    skippable,
    specs: graph.unitSpecs(),
  });
  writeScopeOf(session.check, TestRunScope.Whole, session.repository.root);
  if (selection?.skipsEverything === true) {
    stdout.write(
      `coverage-delta: ${session.workspace} · the cache skipped all ${selection.skipped.length} ` +
        `spec(s) of the whole suite, which passed before over unchanged inputs · because ${reason}`,
    );
    return 0;
  }
  const skipping = selection === null || selection.skipsEverySelected ? null : selection;
  const measured = skipping?.scope ?? scope;
  stdout.write(
    `coverage-delta: running ${session.workspace}'s whole suite · coverage over ` +
      `${measured.length}${skippedNoteOf(skipping)} · because ${reason}`,
  );
  const outcome = runVitest(session, {
    argsOf: reports =>
      suiteRunnerArgs({
        exclude: excludedOf(session, skipping),
        files: [],
        reports,
        root: session.repository.root,
      }),
    scope: measured,
  });
  recordSpecRun(selection, { gaps: outcome.gaps, session });
  return outcome.status;
};

const nothingRelatedLineOf = (workspace: string): string =>
  `coverage-delta: ${workspace} · no changed file is one a spec can be related to, so no spec ran`;

interface Narrowing {
  readonly changed: number;
  readonly failed: number;
  readonly from: string;
  readonly report: TestReportQuery;
}

const narrowedSelectionOf = ({ changed, failed, from }: Narrowing): string =>
  failed === 0
    ? `the specs related to ${changed} file(s) changed since the run at ${from}`
    : `the spec(s) that failed at ${from} and the specs related to ${changed} file(s) ` +
      'changed since';

interface RunDependentSpecsOptions {
  readonly files: readonly string[];
  readonly graph: ImportGraph;
}

export const runDependentSpecs = (
  session: VitestSession,
  { files, graph }: RunDependentSpecsOptions,
): number => {
  if (vitestRelatablePathsOf(files).length === 0) {
    stdout.write(nothingRelatedLineOf(session.workspace));
    return 0;
  }
  const selection = specSelectionOf(session, {
    scope: [],
    selects: everySpec,
    skippable: SpecSkippable.Dependent,
    specs: graph.unitSpecs(),
  });
  if (selection?.skipsEverySelected === true) {
    stdout.write(
      `coverage-delta: ${session.workspace} · the cache skipped all ${selection.skipped.length} ` +
        'spec(s) of the workspace, which passed before over unchanged inputs',
    );
    return 0;
  }
  const config = writeRelatedConfig(session.repository, session.owner);
  stdout.write(
    `coverage-delta: ${session.workspace} · the specs related to ${files.length} changed file(s) ` +
      `of its dependencies · no coverage${skippedNoteOf(selection)}`,
  );
  const outcome = runVitest(session, {
    argsOf: reports =>
      runnerArgs({
        config,
        exclude: excludedOf(session, selection),
        related: files,
        reports,
        root: session.repository.root,
      }),
    scope: [],
  });
  recordSpecRun(selection, { gaps: null, session });
  return outcome.status;
};

/**
 * Defines the sources {@link runProbe} measures, and those the whole suite measures where the probe
 * cannot answer.
 */
interface RunProbeOptions {
  /**
   * The repository-relative sources the whole change scopes, which a whole-suite run measures.
   */
  readonly branchScope: readonly string[];
  readonly graph: ImportGraph;
  /**
   * The repository-relative sources the probe measures.
   */
  readonly scope: readonly string[];
}

const runProbe = (
  session: VitestSession,
  { branchScope, graph, scope }: RunProbeOptions,
): number => {
  const spec = graph.unitSpecs().at(0);
  if (spec !== undefined) {
    stdout.write(
      `coverage-delta: ${session.workspace} · no spec reached the changed files, so running ` +
        `${spec} · coverage over ${scope.length}`,
    );
    const selection = specSelectionOf(session, {
      scope: [],
      selects: () => false,
      skippable: SpecSkippable.None,
      specs: [spec],
    });
    const outcome = runVitest(session, {
      argsOf: reports => suiteRunnerArgs({ files: [spec], reports, root: session.repository.root }),
      scope,
    });
    recordSpecRun(selection, { gaps: null, session });
    if (outcome.gaps !== null) {
      return outcome.status;
    }
  }
  return runWholeSuite(session, {
    graph,
    reason: 'no spec reached the changed files, and no single spec measured them',
    scope: branchScope,
    skippable: SpecSkippable.None,
  });
};

/**
 * Defines which specs {@link runRelated} runs and which sources it measures.
 */
interface RunRelatedOptions {
  /**
   * The repository-relative sources the whole change scopes, which a whole-suite run measures.
   */
  readonly branchScope: readonly string[];
  /**
   * The changed files of libraries the workspace depends on, whose related specs join the run.
   */
  readonly dependencyFiles: readonly string[];
  readonly graph: ImportGraph;
  /**
   * The earlier run the selection is narrowed from, or null where the run is not narrowed.
   */
  readonly narrowing: Narrowing | null;
  readonly run: ScopedRun;
}

export const runRelated = (
  session: VitestSession,
  { branchScope, dependencyFiles, graph, narrowing, run }: RunRelatedOptions,
): number => {
  const related = vitestRelatablePathsOf([...new Set([...run.related, ...dependencyFiles])]);
  if (related.length === 0) {
    stdout.write(nothingRelatedLineOf(session.workspace));
    writeScopeOf(session.check, TestRunScope.Narrow, session.repository.root);
    return 0;
  }
  if (narrowing !== null) {
    writeTestNarrowing(narrowing.report, narrowing.from);
  }
  const selection = specSelectionOf(session, {
    scope: run.scope,
    selects: dependencyFiles.length === 0 ? reachedBy(run.related) : everySpec,
    skippable: SpecSelection.skippableFor(dependencyFiles),
    specs: graph.unitSpecs(),
  });
  if (selection?.skipsEverything === true) {
    stdout.write(
      `coverage-delta: ${session.workspace} · the cache skipped all ${selection.skipped.length} ` +
        'selected spec(s), which passed before over unchanged inputs',
    );
    writeScopeOf(session.check, TestRunScope.Narrow, session.repository.root);
    return 0;
  }
  const scope = selection?.scope ?? run.scope;
  const skippedNote = skippedNoteOf(selection);
  stdout.write(
    narrowing === null
      ? `coverage-delta: ${session.workspace} · the specs related to ` +
          `${vitestRelatablePathsOf(run.related).length} file(s) · ` +
          `coverage over ${scope.length}${skippedNote}`
      : `coverage-delta: ${session.workspace} · ${narrowedSelectionOf(narrowing)} · coverage ` +
          `over ${scope.length}${skippedNote}`,
  );
  const config =
    dependencyFiles.length === 0 ? null : writeRelatedConfig(session.repository, session.owner);
  const outcome = runVitest(session, {
    argsOf: reports =>
      runnerArgs({
        config,
        exclude: excludedOf(session, selection),
        related,
        reports,
        root: session.repository.root,
      }),
    scope,
  });
  recordSpecRun(selection, { gaps: outcome.gaps, session });
  if (scope.length === 0 || outcome.status === 0 || outcome.gaps !== null) {
    writeScopeOf(session.check, TestRunScope.Narrow, session.repository.root);
  }
  if (scope.length > 0 && outcome.status === 0 && outcome.gaps === null) {
    if (narrowing !== null) {
      clearTestNarrowing(narrowing.report);
    }
    return runProbe(session, { branchScope, graph, scope });
  }
  return outcome.status;
};

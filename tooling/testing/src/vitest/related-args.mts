import { join } from 'node:path';

import { pathsOutsideRole } from '../suite-files/roles.mts';

const GlobMetacharacters = /[\\*?[\]{}()!+@]/g;

/**
 * Drops the suite inputs from the paths handed to Vitest's related-test selection.
 *
 * Vitest's `forceRerunTriggers` makes a related manifest or runner config rerun every spec, so
 * handing one over turns a related run into the whole suite.
 */
export const vitestRelatablePathsOf = (paths: readonly string[]): string[] =>
  pathsOutsideRole(paths, 'suite-input');

/**
 * Builds the arguments that make Vitest measure coverage into a reports directory, or none where
 * no directory is given.
 *
 * Coverage is reported on a failing run too, because Vitest's `reportOnFailure` is off by default:
 * a failing run would otherwise measure nothing.
 *
 * The coverage thresholds are zeroed, because Vitest fails a run whose coverage falls short of the
 * thresholds a workspace's config sets. The exit status could then not tell a failing test from
 * short coverage.
 */
const coverageArgsOf = (reports: null | string): string[] =>
  reports === null
    ? []
    : [
        '--coverage.enabled',
        '--coverage.reportOnFailure',
        '--coverage.reporter=json',
        '--coverage.reporter=text-summary',
        `--coverage.reportsDirectory=${reports}`,
        '--coverage.thresholds.lines=0',
        '--coverage.thresholds.functions=0',
        '--coverage.thresholds.branches=0',
        '--coverage.thresholds.statements=0',
      ];

/**
 * Defines what {@link runnerArgs} selects and where it writes coverage.
 */
export interface RunnerArgsOptions {
  /**
   * The path of the Vitest config to run with, or null to run with the workspace's own.
   *
   * A dependent of a compiled library imports the library's dist, so Vitest's import graph never
   * reaches the changed source, and specs that only import the library never run. A config that
   * aliases the library to its source is what lets related-test selection follow the import.
   */
  readonly config: null | string;
  /**
   * The spec paths, relative to the runner's working directory, that the run skips.
   *
   * Vitest's `--exclude` takes a glob, so each path has its glob metacharacters escaped: a route
   * file such as `app/routes/($lang).[id].test.tsx` would otherwise match the wrong files or none.
   */
  readonly exclude: readonly string[];
  /**
   * The repository-relative paths whose related specs the run selects, suite inputs aside.
   */
  readonly related: readonly string[];
  /**
   * The directory the runner writes its coverage reports into, or null where nothing is measured.
   */
  readonly reports: null | string;
  /**
   * The checkout the related paths are relative to.
   */
  readonly root: string;
}

/**
 * Returns the arguments that make Vitest run the specs related to some paths other than suite
 * inputs, minus the specs to skip, measuring coverage where a reports directory is given.
 *
 * @param {RunnerArgsOptions} options
 *   The related paths, the specs to skip, the Vitest config, the reports directory and the
 *   checkout.
 *
 * @returns {string[]} The arguments after the runner's executable.
 */
export const runnerArgs = ({
  config,
  exclude,
  related,
  reports,
  root,
}: RunnerArgsOptions): string[] => {
  const paths = vitestRelatablePathsOf(related).map(path => join(root, path));
  return [
    'related',
    '--run',
    '--passWithNoTests',
    ...(config === null ? [] : ['--config', config]),
    ...coverageArgsOf(reports),
    ...exclude.map(path => `--exclude=${path.replace(GlobMetacharacters, '\\$&')}`),
    ...paths,
  ];
};

export interface SpecFilesRunnerArgsOptions {
  readonly files: readonly string[];
  readonly root: string;
}

/**
 * Returns the arguments that make Vitest run the given spec files, measuring no coverage.
 *
 * The arguments answer to these behaviors of Vitest:
 *
 * 1. It matches a file filter by inclusion, so every spec file whose path contains a given one runs
 *    beside it.
 * 2. Its `related` command also runs the specs that import the named files, so the plain `run`
 *    command is used instead.
 * 3. It fails a run that finds no test at all only without `--passWithNoTests`, so that flag is
 *    left out.
 *
 * @param {SpecFilesRunnerArgsOptions} options
 *   The spec paths, relative to the checkout, and the checkout.
 *
 * @returns {string[]} The arguments after the runner's executable.
 */
export const specFilesRunnerArgs = ({ files, root }: SpecFilesRunnerArgsOptions): string[] => [
  'run',
  ...files.map(path => join(root, path)),
];

/**
 * Defines which spec files {@link suiteRunnerArgs} runs, which it skips and where it writes
 * coverage.
 */
export interface SuiteRunnerArgsOptions extends SpecFilesRunnerArgsOptions {
  /**
   * The plain spec paths, relative to the runner's working directory, that the run skips.
   *
   * {@link suiteRunnerArgs} escapes each path's glob metacharacters as for
   * {@link RunnerArgsOptions.exclude}, so a path escaped by the caller would be escaped twice and
   * match nothing.
   *
   * @default An empty list, so the run skips no spec.
   */
  readonly exclude?: readonly string[];
  /**
   * The directory the runner writes its coverage reports into, or null where nothing is measured.
   */
  readonly reports: null | string;
}

/**
 * Returns the arguments that make Vitest run the given spec files, or the whole suite where none is
 * given, minus the specs to skip, measuring coverage where a reports directory is given.
 *
 * @param {SuiteRunnerArgsOptions} options
 *   The spec paths, relative to the checkout, the specs to skip, the reports directory and the
 *   checkout.
 *
 * @returns {string[]} The arguments after the runner's executable.
 */
export const suiteRunnerArgs = ({
  exclude = [],
  files,
  reports,
  root,
}: SuiteRunnerArgsOptions): string[] => [
  ...specFilesRunnerArgs({ files, root }),
  ...coverageArgsOf(reports),
  ...exclude.map(path => `--exclude=${path.replace(GlobMetacharacters, '\\$&')}`),
];

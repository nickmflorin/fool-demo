/**
 * Defines what a changed file is to the suite that runs over it.
 */
export type ChangeRole = 'other' | 'snapshot' | 'source' | 'spec' | 'suite-input' | 'test-support';

const SuiteInputNames = [
  String.raw`package\.json`,
  String.raw`tsconfig[^/]*\.json`,
  String.raw`(vitest|vite)\.[^/]+`,
  String.raw`[^/]+\.setup\.[cm]?[jt]sx?`,
  String.raw`[^/]+\.cjs`,
];

const SuiteInput = new RegExp(`(^|/)(${SuiteInputNames.join('|')})$`);

const IntegrationRunnerConfig = /(^|\/)vitest\.integration\.config\.[cm]?[jt]s$/;

const Snapshot = /(^|\/)__snapshots__\/([^/]+)\.snap$/;

const Spec = /\.(test|spec)\.[cm]?[jt]sx?$/;

const TestSupport = /(^|\/)(tests?|__mocks__)\//;

const Source = /\.[cm]?[jt]sx?$/;

/**
 * Reports whether a path ends in a JavaScript or TypeScript module extension.
 */
export const isSourceFile = (path: string): boolean => Source.test(path);

const IntegrationSpec = /\.integration\.test\.[cm]?[jt]sx?$/;

/**
 * Reports whether a path names an integration spec file.
 */
export const isIntegrationSpec = (path: string): boolean => IntegrationSpec.test(path);

/**
 * Classifies a changed file by what it is to the suite that runs over it.
 *
 * @param {string} path The changed file, relative to the repository root.
 *
 * @returns {ChangeRole} The file's role.
 */
export const roleOf = (path: string): ChangeRole => {
  if (IntegrationRunnerConfig.test(path)) {
    return 'other';
  }
  if (SuiteInput.test(path)) {
    return 'suite-input';
  }
  if (Snapshot.test(path)) {
    return 'snapshot';
  }
  if (Spec.test(path)) {
    return 'spec';
  }
  if (TestSupport.test(path)) {
    return 'test-support';
  }
  return Source.test(path) ? 'source' : 'other';
};

/**
 * Selects the changed files that have one role, in the order given.
 */
export const pathsOfRole = (paths: readonly string[], role: ChangeRole): string[] =>
  paths.filter(path => roleOf(path) === role);

/**
 * Selects the changed files that have any role but one, in the order given.
 */
export const pathsOutsideRole = (paths: readonly string[], role: ChangeRole): string[] =>
  paths.filter(path => roleOf(path) !== role);

/**
 * Checks whether a changed file is a spec, as opposed to a snapshot, a suite input or a helper that
 * a suite reads beside one.
 *
 * @param {string} path The changed file, relative to the repository root.
 *
 * @returns {boolean} Whether the file is a spec.
 */
export const isSpecFile = (path: string): boolean => roleOf(path) === 'spec';

/**
 * Resolves a snapshot file to the spec that writes it, one directory above it.
 *
 * @param {string} path A path under a `__snapshots__` directory.
 *
 * @returns {string | null} The spec's path, or null when the path is not a snapshot.
 */
export const specOfSnapshot = (path: string): null | string => {
  const match = Snapshot.exec(path);
  const separator = match?.at(1);
  const spec = match?.at(2);
  return match === null || separator === undefined || spec === undefined
    ? null
    : `${path.slice(0, match.index)}${separator}${spec}`;
};

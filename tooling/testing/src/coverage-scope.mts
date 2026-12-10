import { dirname, matchesGlob, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Defines the environment variable naming the files a coverage run is scoped to, as absolute paths
 * one per line.
 */
export const CoverageScopeVariable = 'LARDER_COVERAGE_SCOPE';

const UnmatchableInclude = '.coverage-scope-empty';

const GlobSyntax = /[()[\]{}*?!+@]/g;

/**
 * Escapes a path so that a glob matches it literally.
 *
 * @param {string} path A path relative to the coverage root.
 *
 * @returns {string} The path, with every character a glob reads as syntax escaped.
 */
export const escapeGlob = (path: string): string => path.replace(GlobSyntax, '\\$&');

const scopedFilesUnder = (root: string): null | string[] => {
  const scope = process.env[CoverageScopeVariable];
  if (scope === undefined || scope === '') {
    return null;
  }
  return scope
    .split('\n')
    .filter(file => file !== '')
    .map(file => relative(root, file))
    .filter(file => file !== '..' && !file.startsWith(`..${sep}`));
};

const asLiteralGlobs = (files: readonly string[]): string[] =>
  files.length === 0 ? [UnmatchableInclude] : files.map(escapeGlob);

/**
 * Narrows a Vitest coverage `include` to the scoped files it already matches, or returns it
 * unchanged when {@link CoverageScopeVariable} is unset.
 *
 * @param {readonly string[]} include The workspace's coverage patterns, relative to its root.
 * @param {string} configUrl The config module's `import.meta.url`, whose directory is the root.
 *
 * @returns {string[]} The patterns, or the scoped files they match as literal globs.
 */
export const scopedCoverageInclude = (include: readonly string[], configUrl: string): string[] => {
  const scoped = scopedFilesUnder(dirname(fileURLToPath(configUrl)));
  return scoped === null
    ? [...include]
    : asLiteralGlobs(scoped.filter(file => include.some(pattern => matchesGlob(file, pattern))));
};

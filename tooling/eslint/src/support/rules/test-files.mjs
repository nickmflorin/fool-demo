/**
 * Builds the file patterns the testing modules share, which scope themselves by filename rather
 * than by directory.
 */

const TypeScriptExtensions = ['.ts', '.mts', '.cts', '.tsx'];

const JavaScriptExtensions = ['.js', '.cjs', '.mjs', '.jsx'];

/**
 * Defines the extension-less patterns matching a spec file under either naming convention, plus the
 * qualified '.spec' variants a suite carries when its tier is part of the filename.
 */
export const TestFileNames = ['**/*.test', '**/*.spec', '**/*.e2e-spec', '**/*.integration-spec'];

/**
 * Builds the extension-less patterns matching a runner's configuration, setup and pre-setup files.
 *
 * @param {string} runner The runner name the files are prefixed with, such as 'vitest'.
 *
 * @returns {string[]} The extension-less patterns matching that runner's support files.
 */
export const setupFileNames = runner => [
  `**/${runner}.config`,
  `**/${runner}.*.config`,
  `**/${runner}.setup`,
  `**/${runner}.*.setup`,
  `**/${runner}.presetup`,
  `**/${runner}.*.presetup`,
];

/**
 * Expands extension-less file patterns across the extensions in scope.
 *
 * @param {string[]} patterns The extension-less patterns to expand.
 * @param {'both' | 'js' | 'ts'} scope Which language's extensions to expand across.
 *
 * @throws {Error} If the scope is not one of the three supported values.
 *
 * @returns {string[]} The expanded glob patterns.
 */
export const withTestFileExtensions = (patterns, scope) => {
  const extensions = {
    both: [...TypeScriptExtensions, ...JavaScriptExtensions],
    js: JavaScriptExtensions,
    ts: TypeScriptExtensions,
  }[scope];
  if (extensions === undefined) {
    throw new Error(`Invalid scope '${scope}'!`);
  }
  return extensions.flatMap(extension => patterns.map(pattern => `${pattern}${extension}`));
};

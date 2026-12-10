/**
 * Defines the configuration that keeps a module's `/index.mts` in the imports of a workspace whose
 * TypeScript Node runs directly.
 *
 * The base config strips a redundant `/index` from a specifier, which holds where a bundler or the
 * compiler resolves a directory. Node performs no directory resolution, so in a file it runs itself
 * the stripped specifier fails to load and the index file has to be named.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    files: ['**/*.mts'],
    rules: {
      'import-x/no-useless-path-segments': ['error', { commonjs: true, noUselessIndex: false }],
    },
  },
];

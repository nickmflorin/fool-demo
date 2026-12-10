import vitestPlugin from '@vitest/eslint-plugin';

import { TestFileNames, withTestFileExtensions } from '../../support/rules/test-files.mjs';

/**
 * Defines the configuration that switches every Vitest rule off for a harness, whose specs run
 * under Playwright, and restores the TypeScript rules the base relaxes for a Vitest suite.
 *
 * The relaxations answer to how a Vitest suite mocks its collaborators, and a harness drives the
 * deployed apps through a browser rather than mocking anything.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    files: withTestFileExtensions(TestFileNames, 'both'),
    rules: Object.fromEntries(
      Object.keys(vitestPlugin.rules).map(name => [`vitest/${name}`, 'off']),
    ),
  },
  {
    files: withTestFileExtensions(TestFileNames, 'ts'),
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/require-await': 'error',
      '@typescript-eslint/unbound-method': 'error',
    },
  },
];

import vitestPlugin from '@vitest/eslint-plugin';

import {
  setupFileNames,
  TestFileNames,
  withTestFileExtensions,
} from '../../support/rules/test-files.mjs';

const SetupFileNames = setupFileNames('vitest');

/**
 * Defines the plugin's whole rule set, each rule it enables raised to `error`.
 *
 * The plugin's 'all' config ships most of its rules at `warn`, and a warning in the shared
 * configuration is a softened rule every workspace inherits.
 */
const AllRulesAtError = Object.fromEntries(
  Object.entries(vitestPlugin.configs.all.rules).map(([ruleId, severity]) => [
    ruleId,
    severity === 'warn' ? 'error' : severity,
  ]),
);

/**
 * Defines the spec filenames `vitest/consistent-test-filename` accepts: every name
 * {@link TestFileNames} recognizes as a spec, rather than the rule's `.test` alone.
 */
const SpecFilenamePattern = `(${TestFileNames.map(name =>
  name.slice('**/*'.length).replaceAll('.', String.raw`\.`),
).join('|')})\\.[cm]?[jt]sx?$`;

/**
 * Defines the rules a Vitest configuration or setup file is exempt from, both permanently.
 *
 * The runner loads these files before any module under test, so no application logger exists for
 * them to write through, and a hook at a setup file's top level applies to every spec in the
 * workspace, where one inside a `describe` would apply to none.
 *
 * @type {import('eslint').Linter.Config}
 */
const SetupFileExemptions = {
  files: withTestFileExtensions(SetupFileNames, 'both'),
  rules: {
    'no-console': 'off',
    'vitest/require-top-level-describe': 'off',
  },
};

/**
 * Defines the severity `vitest/no-disabled-tests` runs at.
 *
 * A skipped test is a silent coverage gap that reports a pass; 'test.todo' declares the same intent
 * honestly.
 */
const NoDisabledTestsSeverity = 'error';

/**
 * Defines the `vitest/prefer-expect-assertions` entry, scoped to async tests.
 *
 * An async test whose expectations never ran reports a pass forever, and only an async test carries
 * that hazard.
 *
 * @type {['error', { onlyFunctionsWithAsyncKeyword: boolean }]}
 */
const AsyncExpectAssertionsEntry = ['error', { onlyFunctionsWithAsyncKeyword: true }];

/**
 * Defines the test-file structure and the practices that make a test prove something, for every
 * suite the repository runs under Vitest.
 *
 * The plugin's 'all' config is extended and then narrowed, so a rule the plugin adds later arrives
 * enabled rather than unnoticed.
 *
 * Safety rules are pointedly not relaxed here. The unsafe-type family, promise correctness and the
 * disable policy all apply to tests in full, because a test full of unsafe casts silently stops
 * testing what it claims to. Only the rules whose rationale does not hold in a test context are
 * adjusted, and each adjustment lives here rather than in a disable comment.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    ...vitestPlugin.configs.all,
    files: withTestFileExtensions([...SetupFileNames, ...TestFileNames], 'both'),
    rules: {
      ...AllRulesAtError,
      'larder/no-wholesale-module-mocks': 'error',
      'vitest/consistent-test-filename': ['error', { pattern: SpecFilenamePattern }],
      'vitest/consistent-test-it': 'error',
      /* The plugin's defaults, plus the two type-level assertions: a test that pins a type with
         expectTypeOf proves something at typecheck, and counts as asserting. The plugin's
         'typecheck' setting adds the same two names but also changes valid-title and
         prefer-describe-function-title, so the names are listed here instead. */
      'vitest/expect-expect': [
        'error',
        { assertFunctionNames: ['expect', 'assert', 'expectTypeOf', 'assertType'] },
      ],
      'vitest/max-nested-describe': ['error', { max: 6 }],
      'vitest/no-disabled-tests': NoDisabledTestsSeverity,
      'vitest/no-duplicate-hooks': 'error',
      'vitest/no-hooks': 'off',
      'vitest/padding-around-after-all-blocks': 'off',
      'vitest/padding-around-after-each-blocks': 'off',
      'vitest/padding-around-all': 'off',
      'vitest/padding-around-before-all-blocks': 'off',
      'vitest/padding-around-before-each-blocks': 'off',
      'vitest/padding-around-describe-blocks': 'error',
      'vitest/padding-around-expect-groups': 'off',
      'vitest/padding-around-test-blocks': 'error',
      /* Off: its FIX rewrites toHaveBeenCalled() and toHaveBeenCalledOnce() into their '*With'
         forms with NO arguments, asserting a zero-argument call. */
      'vitest/prefer-called-with': 'off',
      /* Off: its FIX replaces a string title with any same-named identifier in scope, without type
         information. A title naming a non-function export (an xstate machine, a schema, a config
         object) is rewritten into a describe() call no overload accepts, and the corruption lands
         automatically on save and in the fast-format pass. */
      'vitest/prefer-describe-function-title': 'off',
      'vitest/prefer-expect-assertions': AsyncExpectAssertionsEntry,
      /* Off: its FIX assumes the awaited expression is a promise, and '.resolves' fails outright
         against a synchronous value. */
      'vitest/prefer-expect-resolves': 'off',
      /* Off: its FIX rewrites vi.mock('path') into the typed vi.mock(import('path')) form, making
         every deliberately-loose factory a tsc error. */
      'vitest/prefer-import-in-mock': 'off',
      'vitest/prefer-importing-vitest-globals': 'off',
      /* Off: its FIX lowercases a title's first character, mangling every title that opens with an
         identifier. */
      'vitest/prefer-lowercase-title': 'off',
      /* Off: its FIX turns the lazy mockImplementation(() => X) into the eager mockReturnValue(X),
         so X is built once rather than on every call. */
      'vitest/prefer-mock-return-shorthand': 'off',
      /* Off: its FIXER emits invalid syntax on a property-assignment mock, and fixers run
         automatically on save and pre-commit. */
      'vitest/prefer-spy-on': 'off',
      /* Off: its FIX rewrites toBeTruthy()/toBeFalsy() into toBe(true)/toBe(false), which never
         passes for a non-boolean truthiness check. */
      'vitest/prefer-strict-boolean-matchers': 'off',
      'vitest/prefer-todo': 'error',
      /* Off with the rest of the typed-mock family: its FIX converts (fn as vitest.Mock) casts to
         the typed mocked() accessor, which rejects the suites' loose stand-ins. */
      'vitest/prefer-vi-mocked': 'off',
      'vitest/require-hook': 'off',
      /* Off: its FIX types the mock while the factories stay loose, flipping the typecheck gate
         red. */
      'vitest/require-mock-type-parameters': 'off',
      /* Off alongside the TypeScript equivalent below; mocking idioms trip it constantly. */
      'vitest/unbound-method': 'off',
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
    },
  },
  SetupFileExemptions,
  {
    files: withTestFileExtensions([...SetupFileNames, ...TestFileNames], 'ts'),
    rules: {
      /* Suites type mock factories and importActual calls against modules they never import as a
         value, so the inline `typeof import('...')` annotation is the idiom rather than a defect,
         and a runtime import kept solely to feed `vi.mock` is not "only used as a type". */
      '@typescript-eslint/consistent-type-imports': 'off',
      /* An async test body containing no await is a normal shape, and passing an unbound method to
         a mock is the idiom rather than a defect. */
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
  {
    files: withTestFileExtensions([...SetupFileNames, ...TestFileNames], 'js'),
    rules: {
      /* The plugin's one type-aware rule (already off above for other reasons), which would throw
         rather than degrade on JS-extension files excluded from the type program. Mirrors
         'disableTypeChecked'; keep in step with the plugin's requiresTypeChecking set. */
      'vitest/unbound-method': 'off',
    },
  },
];

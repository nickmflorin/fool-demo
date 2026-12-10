import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

/**
 * Defines the files still allowed a described `@ts-expect-error`, a directive the base bans
 * outright.
 *
 * The list only shrinks: a file leaves when its directives are converted, and no file is added.
 */
export const TsCommentGrandfathered = [
  '**/app/lib/tests/console-selection.test.ts',
  '**/tests/affected/is-inert-change.test.mts',
  '**/tests/config/sweeps.test.mts',
  '**/tests/model/rules/selection/gates/gates/gated-stems-for.test.mts',
  '**/tests/skills/rewriting-jsdoc/jsdoc-sweep/sweep.test.mts',
  '**/tests/source/edit-kinds.test.mts',
  '**/tests/sweeps/comments/case.test.mts',
  '**/tests/sweeps/comments/queues.test.mts',
  '**/tests/typeguards/enum-guard.test.ts',
  '**/tests/types/subset.test.ts',
];

/**
 * Defines the files still allowed a described `@ts-ignore` beside a described `@ts-expect-error`,
 * both directives the base bans outright.
 *
 * The list only shrinks: a file leaves when its directives are converted, and no file is added.
 */
export const TsIgnoreGrandfathered = [
  '**/tests/affected/is-inert-change.test.mts',
  '**/tests/config/sweeps.test.mts',
  '**/tests/source/edit-kinds.test.mts',
];

/**
 * Defines the files still allowed a described `@ts-nocheck` beside the other two described
 * directives, all three of which the base bans outright.
 *
 * The list only shrinks: a file leaves when its directives are converted, and no file is added.
 */
export const TsNocheckGrandfathered = ['**/tests/source/edit-kinds.test.mts'];

/**
 * Defines the type-aware core, and the only module in the composition requiring type information.
 *
 * The option 'projectService: true' is what lets this scale in a monorepo without duplication: each
 * linted file resolves against the nearest tsconfig, which is the workspace's own, so every
 * workspace's lint run builds a bounded type program from its own configuration and no workspace
 * config ever repeats parser or language options.
 *
 * The 'no-unsafe-*' family is the reason the module exists. Those rules catch what looks fine in
 * review and fails in production, and they are where generated code goes wrong, because an agent's
 * output is syntactically immaculate by construction.
 *
 * Plain JavaScript has no type program, so the type-checked rules are switched off there rather
 * than left to produce noise instead of safety.
 *
 * The composition runs through ESLint's own 'defineConfig' rather than the 'tseslint.config'
 * helper. The two flatten 'extends' identically, but the helper returns typescript-eslint's own
 * 'FlatConfig' types, which are not assignable to the 'Linter.Config[]' contract every module in
 * this package exports, because its 'LanguageOptions' is a closed interface where ESLint's requires
 * an index signature.
 */
export default defineConfig(
  {
    extends: [...tseslint.configs.recommendedTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    files: ['**/*.ts', '**/*.tsx', '**/*.mts', '**/*.cts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
      },
    },
    rules: {
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-check': false, 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
      '@typescript-eslint/ban-tslint-comment': 'error',
      /* The keywords 'type' and 'interface' are not interchangeable, so the choice stays with the
         author. */
      '@typescript-eslint/consistent-type-definitions': 'off',
      /* The style 'separate-type-imports' rather than inline, for the runtime reason recorded on
         'import-x/consistent-type-specifier-style': the inline form leaves a bare side-effect
         import behind, which fails for a module that exists only as generated types. Keep the two
         rules in step: they fix the same code in opposite directions otherwise. */
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          fixStyle: 'separate-type-imports',
          prefer: 'type-imports',
        },
      ],
      '@typescript-eslint/dot-notation': [
        'error',
        {
          allowIndexSignaturePropertyAccess: true,
          allowPrivateClassPropertyAccess: true,
          allowProtectedClassPropertyAccess: true,
        },
      ],
      '@typescript-eslint/no-base-to-string': 'error',
      '@typescript-eslint/no-empty-function': 'error',
      '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'always' }],
      '@typescript-eslint/no-explicit-any': ['error', { ignoreRestArgs: true }],
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-inferrable-types': 'error',
      '@typescript-eslint/no-meaningless-void-operator': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      '@typescript-eslint/no-non-null-asserted-optional-chain': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-require-imports': 'error',
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-this-alias': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      /* Off: its FIX removes load-bearing casts, its type judgment diverging from the type-check
         program's. */
      '@typescript-eslint/no-unnecessary-type-assertion': 'off',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-enum-comparison': 'error',
      '@typescript-eslint/no-unsafe-function-type': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
          varsIgnorePattern: '^_',
        },
      ],
      /* It pushes toward the non-null assertion that 'no-non-null-assertion' bans, so leaving it on
         would make two rules argue with each other. */
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      /* React Router's loader/action protocol throws `redirect()` (a `Response`) and `data()` (a
         `DataWithResponseInit`) as control flow, and a route `ErrorBoundary` re-throws the
         `ErrorResponse` it cannot present so the boundary above renders it. The allow list names
         exactly those three types, so everything else the rule guards against still reports. */
      '@typescript-eslint/only-throw-error': [
        'error',
        {
          allow: [
            { from: 'lib', name: 'Response' },
            { from: 'package', name: 'DataWithResponseInit', package: 'react-router' },
            { from: 'package', name: 'ErrorResponse', package: 'react-router' },
          ],
        },
      ],
      '@typescript-eslint/prefer-as-const': 'error',
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        { ignorePrimitives: { bigint: false, boolean: false, number: false, string: true } },
      ],
      '@typescript-eslint/prefer-optional-chain': 'error',
      '@typescript-eslint/prefer-promise-reject-errors': 'error',
      '@typescript-eslint/require-await': 'error',
      '@typescript-eslint/restrict-template-expressions': 'error',
      '@typescript-eslint/unbound-method': 'error',
      /* Superseded by the type-aware implementations above, which do not false-positive across the
         type and value namespaces or on index signatures. */
      'dot-notation': 'off',
      'larder/finite-set-switch-default': 'error',
      'larder/no-finite-set-branching': 'error',
      'no-shadow': 'off',
      'no-unused-vars': 'off',
    },
  },
  {
    files: TsCommentGrandfathered,
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-check': false,
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
        },
      ],
    },
  },
  {
    files: TsIgnoreGrandfathered,
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-check': false,
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': 'allow-with-description',
          'ts-nocheck': true,
        },
      ],
    },
  },
  {
    files: TsNocheckGrandfathered,
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-check': false,
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': 'allow-with-description',
          'ts-nocheck': 'allow-with-description',
        },
      ],
    },
  },
  {
    extends: [tseslint.configs.disableTypeChecked],
    files: ['**/*.js', '**/*.cjs', '**/*.mjs', '**/*.jsx'],
  },
);

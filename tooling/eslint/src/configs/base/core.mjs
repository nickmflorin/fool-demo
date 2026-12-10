import globals from 'globals';

/* eslint-disable-next-line import-x/no-useless-path-segments -- Node's ESM resolver performs no
   directory-index resolution, so the bare directory throws ERR_UNSUPPORTED_DIR_IMPORT when ESLint
   loads this config through Node. The explicit filename is the only specifier that resolves, and
   the rule's fix would break the config at load. */
import { LarderPlugin } from '../../plugins/larder/index.mjs';
import { constructRestrictedImportsRule } from '../../support/rules/restricted-imports.mjs';
import {
  setupFileNames,
  TestFileNames,
  withTestFileExtensions,
} from '../../support/rules/test-files.mjs';

/**
 * Defines the specs, the setup files and the test folders beside them.
 */
const SpecFiles = [
  '**/tests/**',
  '**/test/**',
  '**/__tests__/**',
  ...withTestFileExtensions([...TestFileNames, ...setupFileNames('vitest')], 'both'),
];

/**
 * Defines the config that swaps 'larder/no-unknown-downcasting' for
 * 'larder/no-unknown-downcasting-in-specs' on the spec files.
 *
 * The flat config takes one severity per rule id, so a separate rule id is what lets a workspace
 * grandfather its specs alone while production code stays at `error`.
 *
 * @type {import('eslint').Linter.Config}
 */
const SpecDowncastingRules = {
  files: SpecFiles,
  rules: {
    'larder/no-unknown-downcasting': 'off',
    'larder/no-unknown-downcasting-in-specs': 'error',
  },
};

/**
 * Defines the config that swaps 'larder/no-external-references' for
 * 'larder/no-external-references-in-specs' on the spec files.
 *
 * A spec's strings other than its titles are fixture data for tooling that parses issue links, so
 * the spec variant reads comments and titles alone. Permanent by design: a spec of that tooling
 * has to hold the bodies the tooling parses.
 *
 * @type {import('eslint').Linter.Config}
 */
const SpecExternalReferenceRules = {
  files: SpecFiles,
  rules: {
    'larder/no-external-references': 'off',
    'larder/no-external-references-in-specs': 'error',
  },
};

/**
 * Defines the files outside production code, where 'larder/no-process-env' and
 * 'larder/no-interpolated-class-names' do not apply.
 *
 * A deployment declares the variables production code reads, and nothing else here is deployed: a
 * spec or a test helper sets the variables its subject reads, and a tool config or a command script
 * at the workspace root runs from the developer's shell with whatever that shell exports. The same
 * files ship no markup.
 */
const NonProductionFiles = [...SpecFiles, 'scripts/**', '*.config.*'];

/**
 * Configures core-language hygiene for every linted file, plus the config-wide language options and
 * the unused-disable-directive lock that makes the disable policy enforceable.
 *
 * This module precedes every plugin module in the composition, so a plugin rule can supersede its
 * core equivalent. The core rules with a type-aware counterpart are switched off again by the
 * TypeScript module, in favor of implementations that do not false-positive.
 *
 * Test globals are deliberately not injected: test files import them explicitly.
 *
 * A rule set to 'off' here is off by recorded decision rather than by omission, and carries its
 * rationale where it sits. Those are candidates for reevaluation, not rejected rules.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    languageOptions: {
      ecmaVersion: 'latest',
      globals: {
        ...globals.browser,
        ...globals.es2021,
        ...globals.node,
      },
      sourceType: 'module',
    },
    linterOptions: {
      /* A disable comment that no longer suppresses anything is itself an error, so a stale
         suppression cannot outlive the violation that justified it. */
      reportUnusedDisableDirectives: 'error',
    },
    /* The namespace for the rules this repository writes itself. What 'no-deprecated-imports'
       restricts, and at what severity, stays a workspace's decision, as does whether a rule that
       bans a package a workspace may not depend on applies at all; 'barrel-exports-only',
       'blank-line-around-declarations', 'no-external-references', 'no-interpolated-class-names',
       'no-process-env', 'no-runtime-type-only-import', 'tests-in-root' and the import boundary
       rules are assigned below, because an index with logic of its own, a multi-line declaration
       not set off from its neighbors, a pointer to a tracker that goes stale with no change in the
       tree, a class name spliced together from fragments the stylesheet generator cannot read, an
       unvalidated environment read, a reach that fails at runtime, a package's spec outside its
       root tests folder, or an edge that breaks the workspace layers, is wrong in every workspace
       alike and cannot be one each workspace opts into. A workspace still reading the process
       environment directly grandfathers 'no-process-env' until it moves onto @larder/environment,
       and a package still holding specs under src/ grandfathers 'tests-in-root' until they move. */
    plugins: { larder: LarderPlugin },
    rules: {
      'arrow-body-style': ['error', 'as-needed'],
      /* Off for now: the false-positive rate is high against the upstream snake_case surfaces this
         repo consumes (Gatekeeper claims, Stripe payloads, TypeORM column metadata), and the
         workarounds cost more than the uniformity buys. */
      camelcase: 'off',
      curly: 'error',
      'dot-notation': ['error', { allowKeywords: true }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'larder/barrel-exports-only': 'error',
      'larder/blank-line-around-declarations': 'error',
      'larder/local-binding-case': 'error',
      'larder/no-bound-member-off-call': 'error',
      'larder/no-domain-boundary-crossing': 'error',
      'larder/no-duplicate-switch-case-bodies': 'error',
      'larder/no-external-module-entry-imports': 'error',
      'larder/no-external-plugin-folder-imports': 'error',
      'larder/no-external-references': 'error',
      'larder/no-interpolated-class-names': 'error',
      'larder/no-member-alias': 'error',
      'larder/no-needless-destructure-rename': 'error',
      'larder/no-process-env': 'error',
      'larder/no-product-source-tooling-imports': 'error',
      'larder/no-queries-boundary-crossing': 'error',
      'larder/no-relative-workspace-crossing': 'error',
      'larder/no-retired-ui-imports': 'error',
      'larder/no-root-imports-of-non-config-workspaces': 'error',
      'larder/no-runtime-type-only-import': 'error',
      'larder/no-tooling-product-imports': 'error',
      'larder/no-ui-base-logger-import': 'error',
      'larder/no-ui-imports-outside-base-star': 'error',
      'larder/no-unknown-downcasting': 'error',
      'larder/no-unlisted-workspace-imports': 'error',
      'larder/no-unsafe-api-client-call': 'error',
      'larder/tests-in-root': 'error',
      'max-lines': 'off',
      'no-alert': 'error',
      /* Off for now: sequential iteration is frequently the correct implementation rather than an
         accidental serialization — ordering dependencies, rate limits, transactional sequences and
         bounded resources are all legitimate — so an error severity would require a large
         population of inline suppressions for code that was right to begin with, which the disable
         policy cannot absorb. */
      'no-await-in-loop': 'off',
      'no-case-declarations': 'error',
      /* Output belongs to the structured logger. Setup files get a scoped allowance in the testing
         modules; everything else that prints goes through the logger. */
      'no-console': 'error',
      'no-delete-var': 'error',
      'no-else-return': 'error',
      'no-empty-function': 'error',
      'no-eval': 'error',
      'no-extra-boolean-cast': 'error',
      'no-inline-comments': 'error',
      'no-lonely-if': 'error',
      'no-multi-assign': 'error',
      'no-multi-str': 'error',
      /* Superseded by 'unicorn/no-negated-condition', which reports the same violations and can fix
         them mechanically. */
      'no-negated-condition': 'off',
      'no-param-reassign': 'error',
      'no-restricted-imports': constructRestrictedImportsRule(),
      'no-restricted-properties': [
        'error',
        {
          message:
            'While safe in local development, a committed screen.debug() call dumps the rendered ' +
            'DOM into CI output on every run.',
          object: 'screen',
          property: 'debug',
        },
      ],
      'no-shadow': 'error',
      'no-sparse-arrays': 'error',
      'no-template-curly-in-string': 'error',
      'no-throw-literal': 'error',
      'no-unneeded-ternary': 'error',
      'no-unreachable': 'error',
      'no-unsafe-optional-chaining': 'error',
      'no-unused-vars': 'error',
      'no-useless-escape': 'error',
      'no-useless-rename': [
        'error',
        {
          ignoreDestructuring: false,
          ignoreExport: false,
          ignoreImport: true,
        },
      ],
      'no-useless-return': 'error',
      'no-var': 'error',
      'no-warning-comments': 'error',
      'object-shorthand': ['error', 'properties'],
      'prefer-arrow-callback': 'error',
      'prefer-const': 'error',
      'require-atomic-updates': 'error',
      'use-isnan': 'error',
    },
  },
  {
    files: NonProductionFiles,
    rules: {
      'larder/no-interpolated-class-names': 'off',
      'larder/no-process-env': 'off',
    },
  },
  SpecDowncastingRules,
  SpecExternalReferenceRules,
];

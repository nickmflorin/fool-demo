import eslintReactPlugin from '@eslint-react/eslint-plugin';
import jsxA11yPlugin from 'eslint-plugin-jsx-a11y';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import reactRefreshPlugin from 'eslint-plugin-react-refresh';
import testingLibraryPlugin from 'eslint-plugin-testing-library';

import { TestFileNames, withTestFileExtensions } from '../../support/rules/test-files.mjs';

/**
 * Defines the 'react/*' rules that duplicate a '@stylistic/*' rule of the same meaning.
 *
 * Ownership goes to '@stylistic' for all of them, because that namespace outlives the legacy
 * plugin's removal and '@eslint-react' defines no equivalent for any of these. Leaving both enabled
 * would double-report every violation under two different rule ids.
 */
const RulesHandledByStylistic = [
  'react/jsx-curly-brace-presence',
  'react/jsx-newline',
  'react/jsx-pascal-case',
];

/**
 * Defines the 'react/*' rules that decide layout, which is Prettier's alone to decide.
 *
 * These are switched off here rather than left to the Prettier compatibility bundle because of the
 * append-safety invariant described below: a workspace appends its React overlay after that bundle,
 * so the bundle has already run by the time these rules are enabled and can no longer reach them.
 */
const RulesHandledByPrettier = ['react/jsx-props-no-multi-spaces', 'react/jsx-wrap-multilines'];

/**
 * @param {readonly string[]} ruleIds
 *   The rule ids to disable.
 *
 * @returns {Record<string, 'off'>}
 *   A rules object mapping each id to 'off'.
 */
const disableAll = ruleIds =>
  ruleIds.reduce((disabled, ruleId) => ({ ...disabled, [ruleId]: 'off' }), {});

/**
 * Defines the files exempt from the rule that bans rendering a Lucide icon as an element.
 *
 * The spinner is the one module whose job is to render a Lucide glyph, so the exemption has no
 * removal condition.
 */
const LucideElementIgnores = ['**/components/loading/Spinner.tsx'];

/**
 * Defines the rules for component authoring shape, hook correctness and JSX accessibility, in the
 * form that holds on every React major.
 *
 * This module is never consumed directly. A workspace adds the overlay for the React major it
 * actually runs ('configs/react-18' or 'configs/react-19'), each of which spreads this module and
 * supplies the version settings, because a rule that is correct on one major can be actively wrong
 * on the other. Nothing version-specific belongs here.
 *
 * React is not in the composed base for the same reason neither testing module is: the workspaces
 * that ship no React at all would otherwise load every React plugin, one of them type-aware, for
 * nothing.
 *
 * Two plugins cover React, which is a transitional state with a decided direction rather than an
 * architecture: '@eslint-react' is type-aware and carries the React 19 migration rules, while
 * 'eslint-plugin-react' is syntactic-only and trails the framework. New third-party rules only
 * ever come from the modern plugin, and a legacy rule is switched off in the same change that
 * enables its modern equivalent, so ownership is never ambiguous.
 *
 * Two rules of the legacy plugin are absent rather than disabled, both because that plugin's
 * implementation calls an ESLint 9 context API that ESLint 10 removed, so enabling either throws at
 * load instead of reporting:
 *
 * 1. The rule 'react/forward-ref-uses-ref' calls 'context.getSourceCode()'. No coverage is lost,
 *    because '@eslint-react/no-forward-ref' bans the wrapper outright under React 19, which is
 *    strictly stronger than policing a wrapper that drops its ref.
 * 2. The rule 'react/jsx-filename-extension' calls 'context.getFilename()'. The TypeScript compiler
 *    already rejects JSX in a '.ts' file, so the rule is redundant with the type gate.
 *
 * **Append-safety invariant.** Because a workspace adds a React overlay to the end of its array,
 * this module lands after the Prettier compatibility bundle rather than before it, so the bundle
 * cannot switch anything off here. Every rule this module enables must therefore be one the bundle
 * would have left alone: nothing that decides layout. The rules that failed that test are listed in
 * {@link RulesHandledByPrettier}. Re-check the invariant against the conflicting set
 * 'eslint-config-prettier' publishes when enabling a new rule here.
 *
 * The accessibility preset is 'strict' rather than 'recommended', which is a choice about escape
 * hatches rather than severities: both ship their rules at error, but 'recommended' softens several
 * with exception options and leaves a few off entirely. An accessibility defect is a correctness
 * defect for anyone using assistive technology, and it is the class a reviewer's eye slides past in
 * JSX.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    plugins: {
      '@eslint-react': eslintReactPlugin,
      'jsx-a11y': jsxA11yPlugin,
      /* Syntactic-only, no React 19 migration rules, TypeScript as an afterthought, and partially
         broken against ESLint 10 as documented above. Being replaced incrementally by
         '@eslint-react'; only the 'react/*' rules already below should remain until each has a
         modern equivalent. */
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
      'react-refresh': reactRefreshPlugin,
    },
    rules: {
      ...reactPlugin.configs.recommended.rules,
      ...reactPlugin.configs['jsx-runtime'].rules,
      /* In v7 'recommended' is a config object, not the flat-config array earlier majors exported,
         so its rules spread directly. It already carries 'immutability', 'refs',
         'set-state-in-effect' and 'use-memo', which are re-listed below only to set severity. */
      ...reactHooksPlugin.configs.recommended.rules,
      ...jsxA11yPlugin.configs.strict.rules,
      ...disableAll(RulesHandledByStylistic),
      ...disableAll(RulesHandledByPrettier),
      '@eslint-react/exhaustive-deps': 'error',
      /* Replaced by the type-aware '@eslint-react' implementation above. Both enabled would
         double-report. */
      'react-hooks/exhaustive-deps': 'off',
      'react-hooks/immutability': 'error',
      'react-hooks/refs': 'error',
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/use-memo': 'error',
      'react-refresh/only-export-components': [
        'error',
        {
          allowConstantExport: true,
          /* Every non-component export of a React Router route module, whose names the framework
             fixes. The router reads them rather than rendering them, so its own route HMR carries
             a change to one instead of React Refresh. The component exports -- the default,
             'ErrorBoundary', 'HydrateFallback' and 'Layout' -- need no entry. */
          allowExportNames: [
            'action',
            'clientAction',
            'clientLoader',
            'clientMiddleware',
            'handle',
            'headers',
            'links',
            'loader',
            'meta',
            'middleware',
            'shouldRevalidate',
          ],
        },
      ],
      /* `asChild` is Radix UI's slot-merging prop: the name is fixed by the upstream API, so a
         component wrapping a Radix primitive -- or re-declaring the prop to forward it -- has no
         predicate-prefixed name available. Permanent by design; it comes out only if Radix renames
         the prop. */
      'react/boolean-prop-naming': [
        'error',
        {
          propTypeNames: ['bool', 'mutuallyExclusiveTrueProps'],
          rule: '^asChild$|^(are|is|has|can|will|should)[A-Z]([A-Za-z0-9]?)+',
        },
      ],
      /* Noisy against modern component idioms, and devtools infer the name. */
      'react/display-name': 'off',
      /* The design-system enforcement hook, which needs an element list to enforce. Encoding that
         list is the library-discipline work's remit, not this configuration's, so the rule stays
         off rather than sitting at error forbidding nothing. */
      'react/forbid-elements': 'off',
      'react/function-component-definition': ['error', { namedComponents: 'arrow-function' }],
      'react/hook-use-state': 'error',
      'react/jsx-boolean-value': 'error',
      'react/jsx-no-duplicate-props': 'error',
      'react/jsx-no-leaked-render': ['error', { validStrategies: ['ternary'] }],
      'react/jsx-no-target-blank': 'error',
      'react/jsx-no-useless-fragment': ['error', { allowExpressions: true }],
      'react/jsx-props-no-spread-multi': 'error',
      'react/no-multi-comp': ['error', { ignoreStateless: true }],
      'react/no-unused-prop-types': 'error',
      'react/prefer-read-only-props': 'error',
      /* TypeScript already does this, better. */
      'react/prop-types': 'off',
    },
  },
  {
    ignores: withTestFileExtensions(TestFileNames, 'both'),
    rules: {
      'larder/one-hook-per-file': 'error',
    },
  },
  {
    rules: {
      'larder/hook-result-binding': 'error',
      'larder/no-submitting-alert-dialog-action': 'error',
    },
  },
  {
    ignores: LucideElementIgnores,
    rules: {
      'larder/no-lucide-elements': 'error',
    },
  },
  {
    files: withTestFileExtensions(TestFileNames, 'both'),
    plugins: {
      'testing-library': testingLibraryPlugin,
    },
    rules: {
      ...testingLibraryPlugin.configs['flat/react'].rules,
      'testing-library/no-debugging-utils': 'error',
      /* Temporarily off: its FIX converts getBy to queryBy inside a chained assertion, making the
         intermediate access possibly-null. */
      'testing-library/prefer-presence-queries': 'off',
    },
  },
];

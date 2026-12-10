import importPlugin from 'eslint-plugin-import-x';
import { InternalScopes } from '@tooling/monorepo/config/scopes';

import {
  setupFileNames,
  TestFileNames,
  withTestFileExtensions,
} from '../../support/rules/test-files.mjs';

const ConfigFileExtensions = ['.js', '.cjs', '.mjs', '.jsx', '.ts', '.mts', '.cts'];

/**
 * Defines the configuration-file name patterns that must default-export because a framework or tool
 * reads the default binding: build and test configuration, generated-route modules, setup files,
 * and the derived format-only ESLint configuration.
 */
const ConfigFileNames = [
  '*.config',
  '*.config.local',
  '*.setup',
  '*.presetup',
  'eslint.config.format',
  'codegen',
  'instrumentation',
];

/**
 * @param {string} pattern The extension-less file name pattern to expand.
 *
 * @returns {string[]} The glob patterns matching that file at any supported extension.
 */
const withConfigFileExtensions = pattern =>
  ConfigFileExtensions.map(extension => `**/${pattern}${extension}`);

/**
 * Defines the modules a framework reads through their default binding, to which the named-export
 * requirement cannot apply:
 *
 * 1. **React Router**: both web applications hand it a default export from their root, entry and
 *    route modules
 * 2. **Storybook**: it reads a story file's default meta object, along with the config and preview
 *    modules under '.storybook'
 * 3. **Intlayer**: it loads each '*.content.ts' dictionary by its default export
 */
const FrameworkDefaultExportPatterns = [
  '**/app/root.tsx',
  '**/app/entry.client.tsx',
  '**/app/entry.server.tsx',
  '**/app/routes/**/*.tsx',
  '**/app/routes.ts',
  '**/*.stories.tsx',
  '**/.storybook/main.ts',
  '**/.storybook/preview.ts',
  '**/*.content.ts',
];

/**
 * Defines the rules switched off for their analysis cost rather than their content. Each duplicates
 * a check the TypeScript compiler already performs, at a cost typed linting cannot absorb, so
 * nothing is lost by leaving them off.
 *
 * @see https://typescript-eslint.io/troubleshooting/typed-linting/performance
 *
 * @type {import('eslint').Linter.RulesRecord}
 */
const RulesDuplicatedByTypeScript = {
  'import-x/default': 'off',
  'import-x/named': 'off',
  'import-x/namespace': 'off',
  'import-x/no-named-as-default-member': 'off',
  'import-x/no-unresolved': 'off',
};

/**
 * Defines the cycle-detection rule entry, switched off for its analysis cost alone. The rule walks
 * the transitive import graph outward from every linted file, which typed linting cannot absorb at
 * this repository's size.
 *
 * Unlike {@link RulesDuplicatedByTypeScript}, disabling this one does forfeit coverage: the
 * TypeScript compiler resolves circular imports silently and reports nothing, and a cycle in a
 * CommonJS module graph is a genuine runtime hazard. One side of the cycle observes a partially
 * initialized module, which in a NestJS module graph surfaces as an undefined binding at
 * decorator-evaluation time, dependent on nothing but import order.
 *
 * @type {import('eslint').Linter.RulesRecord}
 */
const CycleDetectionRule = {
  'import-x/no-cycle': 'off',
};

/**
 * Defines the import groups for first-party internal packages, ranked by architectural layer, so an
 * import from foundational layers always appears in their own group and the order reads as a
 * dependency statement.
 */
const FirstPartyInternalPackages = [
  {
    group: 'external',
    pattern: '{@larder/node-lib,@larder/node-lib/**}',
    position: 'after',
  },
  {
    group: 'external',
    pattern: '{@larder/units,@larder/units/**}',
    position: 'after',
  },
  {
    group: 'external',
    pattern: '{@larder/pantry,@larder/pantry/**}',
    position: 'after',
  },
];

/**
 * Defines the catchall import group for first-party internal packages absent from the
 * {@link FirstPartyInternalPackages} groups, so an import from a package added later still sorts
 * beside the other internal package imports instead of scattering into the generic externals. The
 * scopes are read from {@link InternalScopes}, so a new scope reaches the ordering in the change
 * that declares it.
 */
const FirstPartyInternalCatchall = {
  group: 'external',
  pattern: `{${InternalScopes.map(scope => `${scope}/**`).join(',')}}`,
  position: 'after',
};

/**
 * Defines the pattern marking an import as internal to the ordering rule: anything reached through
 * a workspace scope or a path alias. The aliases are '@/' (the alias the shadcn CLI generates),
 * '~/' (a workspace's own sources root) and '@test/'; the scopes are {@link InternalScopes}.
 */
const InternalWorkspaceImportRegex = `^(?:${['@', '~', '@test', ...InternalScopes]
  .map(prefix => `${prefix}/`)
  .join('|')})`;

/**
 * Defines the configuration for the 'import-x/no-duplicates' rule.
 *
 * 1. 'considerQueryString'
 *    Whether to consider the query string part of the import path when determining duplicates.
 *    In Vite, a query appended to the import of a stylesheet names a different module, often
 *    importing bare for the side effect and again as '?url' for its address.
 * 2. 'prefer-inline'
 *    Whether to prefer inline imports for type-only imports, as opposed to top-level imports.
 *
 * @type {import('eslint').Linter.RuleEntry}
 */
const NoDuplicatesRule = [
  'error',
  {
    considerQueryString: true,
    'prefer-inline': false,
  },
];

/**
 * Configures module-reference discipline: named exports, layered ordering, and the workspace
 * boundaries that relative traversal would otherwise bypass.
 *
 * The plugin is 'eslint-plugin-import-x', registered under its own 'import-x' namespace, so rule
 * keys, settings keys and disable comments all share one prefix, with no legacy-'import' alias.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export default [
  {
    plugins: {
      'import-x': importPlugin,
    },
    rules: {
      /* Top-level rather than inline, because the two forms are not equivalent at runtime. A
         bundler erases 'import type { X } from m' entirely, but for 'import { type X } from m' it
         drops only the specifier and keeps a bare side-effect import of m — which fails outright
         when m has no runtime existence. React Router's generated './+types/*' modules are exactly
         that, so the inline form breaks every route module that imports them. Keep in step with
         '@typescript-eslint/consistent-type-imports' fixStyle. */
      'import-x/consistent-type-specifier-style': ['error', 'prefer-top-level'],
      'import-x/export': 'error',
      'import-x/first': 'error',
      'import-x/newline-after-import': [
        'error',
        { considerComments: true, count: 1, exactCount: true },
      ],
      'import-x/no-default-export': 'error',
      'import-x/no-duplicates': NoDuplicatesRule,
      'import-x/no-empty-named-blocks': 'error',
      'import-x/no-mutable-exports': 'error',
      'import-x/no-relative-packages': 'off',
      'import-x/no-relative-parent-imports': 'off',
      'import-x/no-self-import': 'error',
      'import-x/no-useless-path-segments': ['error', { commonjs: true, noUselessIndex: true }],
      'import-x/order': [
        'error',
        {
          alphabetize: {
            caseInsensitive: true,
            order: 'asc',
            orderImportKind: 'asc',
          },
          /* False so the ladder below orders first-party imports WITHIN the external block rather
             than splitting each rung into its own blank-line-separated paragraph. */
          distinctGroup: false,
          groups: [
            'builtin',
            'external',
            'type',
            'internal',
            'parent',
            'sibling',
            'index',
            'object',
          ],
          'newlines-between': 'always',
          pathGroups: [
            {
              group: 'builtin',
              pattern: 'server-only',
              position: 'before',
            },
            {
              group: 'builtin',
              pattern: '{react,react/**,react-dom,react-dom/**,react-router,react-router/**}',
              position: 'after',
            },
            ...FirstPartyInternalPackages,
            FirstPartyInternalCatchall,
            {
              group: 'internal',
              pattern: '{@/*,@/**,~/*,~/**}',
              position: 'before',
            },
          ],
          pathGroupsExcludedImportTypes: ['react', 'react-router'],
          warnOnUnassignedImports: true,
        },
      ],
      'import-x/prefer-default-export': 'off',
      ...RulesDuplicatedByTypeScript,
      ...CycleDetectionRule,
    },
    settings: {
      'import-x/internal-regex': InternalWorkspaceImportRegex,
      'import-x/parsers': {
        '@typescript-eslint/parser': ['.ts', '.tsx', '.mts', '.cts'],
      },
      'import-x/resolver': {
        typescript: {
          alwaysTryTypes: true,
        },
      },
    },
  },
  {
    files: [
      ...ConfigFileNames.flatMap(pattern => withConfigFileExtensions(pattern)),
      ...FrameworkDefaultExportPatterns,
    ],
    rules: {
      'import-x/no-default-export': 'off',
    },
  },
  {
    files: withTestFileExtensions([...setupFileNames('vitest'), ...TestFileNames], 'both'),
    rules: {
      /* Temporarily off in test files only: Vitest hoists its 'vi.mock' calls above the imports
         but NOT the 'const mock*' bindings those factories close over, so a spec has to declare
         its mocks above its imports. Enabled everywhere outside a spec. */
      'import-x/first': 'off',
    },
  },
];

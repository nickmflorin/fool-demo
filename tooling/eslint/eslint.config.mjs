import config from '@tooling/eslint';
import { constructRestrictedImportsRule, withGrandfatheredRules } from '@tooling/eslint/rules';

import { InternalScopes } from './src/constants.mjs';

export default withGrandfatheredRules(
  [
    ...config,
    {
      /* Every module under src/configs/ is a flat-config array, and a default export is how one is
         consumed. The shared exemption in src/configs/base/import.mjs does not reach them because
         it keys on config-file names (`*.config`, `*.setup`), and these are named for their domain
         (react.mjs, import.mjs). */
      files: ['src/configs/**/*.mjs'],
      rules: {
        'import-x/no-default-export': 'off',
      },
    },
    {
      files: ['src/configs/**', 'src/constants.mjs', 'src/plugins/**', 'src/support/rules/**'],
      rules: {
        'no-restricted-imports': constructRestrictedImportsRule({
          patterns: [
            {
              message:
                "Every workspace's ESLint config loads this module, so it imports no workspace " +
                "but @tooling/monorepo's three import-free modules, the dependents parser, the " +
                'internal scopes and the feature order: one it imported would become a ' +
                'dependency of every workspace, its own dependencies included. See ' +
                'docs/wiki/practices/monorepo/dependencies/tooling-layers.md.',
              regex:
                `^(?!@tooling/monorepo/` +
                `(?:workspaces/dependents|config/scopes|model/feature-graph/order)$)` +
                `(?:${InternalScopes.join('|')})/`,
            },
          ],
        }),
      },
    },
    {
      /* A tooling package is never deployed: the variables it reads are switches the developer's
         shell sets, which no environment declaration describes, so the environment-variables rule
         leaves tooling outside it. */
      files: ['src/**'],
      rules: {
        'larder/no-process-env': 'off',
      },
    },
  ],
  ['larder/blank-line-around-declarations'],
);

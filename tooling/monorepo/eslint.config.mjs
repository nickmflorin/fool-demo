import config from '@tooling/eslint';
import nodeRun from '@tooling/eslint/configs/node-run';
import { withGrandfatheredRules } from '@tooling/eslint/rules';

export default withGrandfatheredRules(
  [
    ...config,
    ...nodeRun,
    {
      /* A tooling package is never deployed: the variables it reads are switches the developer's
         shell sets, which no environment declaration describes, so the environment-variables rule
         leaves tooling outside it. */
      files: ['src/**'],
      rules: {
        'larder/no-process-env': 'off',
      },
    },
    {
      /* This workspace only: a class declares its fields first, then its constructor whatever its
         visibility, then its getters and setters, then its private methods ahead of its public
         ones. */
      rules: {
        'perfectionist/sort-classes': [
          'error',
          {
            groups: [
              'index-signature',
              ['static-property', 'protected-static-property', 'private-static-property'],
              ['property', 'accessor-property'],
              ['protected-property', 'protected-accessor-property'],
              ['private-property', 'private-accessor-property'],
              'static-block',
              'constructor',
              ['static-get-method', 'static-set-method'],
              ['get-method', 'set-method'],
              ['protected-get-method', 'protected-set-method'],
              ['private-get-method', 'private-set-method'],
              ['private-static-method', 'private-static-function-property'],
              ['private-method', 'private-function-property'],
              ['protected-static-method', 'protected-static-function-property'],
              ['protected-method', 'protected-function-property'],
              ['static-method', 'static-function-property'],
              ['method', 'function-property'],
              'unknown',
            ],
            order: 'asc',
            type: 'natural',
          },
        ],
      },
    },
  ],
  [
    'larder/blank-line-around-declarations',
    'larder/no-finite-set-branching',
    'larder/no-needless-destructure-rename',
  ],
);

import config from '@tooling/eslint';
import { withGrandfatheredRules } from '@tooling/eslint/rules';

export default withGrandfatheredRules(
  [
    ...config,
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
  ['larder/no-wholesale-module-mocks'],
);

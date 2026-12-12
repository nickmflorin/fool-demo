import config from '@tooling/eslint';
import nodeRun from '@tooling/eslint/configs/node-run';
import { withGrandfatheredRules } from '@tooling/eslint/rules';

export default withGrandfatheredRules(
  [
    ...config,
    ...nodeRun,
    {
      /* The demo is never deployed: the variables it reads are switches the developer's shell sets,
         which no environment declaration describes, so the environment-variables rule leaves the
         demo outside it. */
      files: ['clients/**', 'hooks/**', 'recorder/**', 'scenario/**', 'sim/**'],
      rules: {
        'larder/no-process-env': 'off',
      },
    },
  ],
  [
    'larder/blank-line-around-declarations',
    'larder/no-finite-set-branching',
    'larder/no-needless-destructure-rename',
    'larder/no-wholesale-module-mocks',
  ],
);

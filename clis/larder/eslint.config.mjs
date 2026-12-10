import config from '@tooling/eslint';
import nodeRun from '@tooling/eslint/configs/node-run';
import { withGrandfatheredRules } from '@tooling/eslint/rules';

export default [
  ...withGrandfatheredRules([...config, ...nodeRun], ['larder/blank-line-around-declarations']),
  {
    /* The entry point hands the process environment to `invocationDir`, which reads the directory
       the command was invoked from. The repository has no environment package to declare that
       through, so the read is direct and stays in this file alone. */
    files: ['src/cli/exec.mts'],
    rules: {
      'larder/no-process-env': 'off',
    },
  },
];

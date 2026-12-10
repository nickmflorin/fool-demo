import config from '@tooling/eslint';
import nodeRun from '@tooling/eslint/configs/node-run';

export default [
  ...config,
  ...nodeRun,
  {
    /* The entry point reads the one variable the service takes, its port. The repository has no
       environment package for it to declare that variable through, so the read is direct and
       stays in this file alone. */
    files: ['src/main.mts'],
    rules: {
      'larder/no-process-env': 'off',
    },
  },
];

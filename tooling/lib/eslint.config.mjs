import config from '@tooling/eslint';
import nodeRun from '@tooling/eslint/configs/node-run';
import { withGrandfatheredRules } from '@tooling/eslint/rules';

export default withGrandfatheredRules(
  [...config, ...nodeRun],
  ['larder/blank-line-around-declarations', 'larder/no-needless-destructure-rename'],
);

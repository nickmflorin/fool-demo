import { toFormatOnlyConfig } from '@tooling/eslint/dev';

import config from './eslint.config.mjs';

export default toFormatOnlyConfig(config, {
  includeTypeAware: process.env.ESLINT_FORMAT_TYPE_AWARE === '1',
});

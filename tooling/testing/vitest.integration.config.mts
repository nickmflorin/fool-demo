import { configDefaults, defineConfig } from 'vitest/config';

import { GitIsolationSetupFile } from './src/git-environment.mts';
import { integrationInputs } from './src/vitest/integration-inputs.mts';
import unit from './vitest.config.mts';

export const IntegrationInputs = integrationInputs(
  ['./vitest.config.mts', '../../.github/workflows/ci.yml'],
  import.meta.url,
);

export default defineConfig({
  ...unit,
  test: {
    ...unit.test,
    coverage: { enabled: false },
    exclude: configDefaults.exclude,
    hookTimeout: 60_000,
    include: ['tests/**/*.integration.test.mts'],
    setupFiles: [GitIsolationSetupFile],
    testTimeout: 60_000,
  },
});

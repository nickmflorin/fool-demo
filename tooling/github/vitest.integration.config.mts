import { configDefaults, defineConfig } from 'vitest/config';
import { GitIsolationSetupFile } from '@tooling/testing/git-environment';
import { integrationInputs } from '@tooling/testing/vitest/integration-inputs';

import unit from './vitest.config.mts';

export const IntegrationInputs = integrationInputs(
  ['./vitest.config.mts', '../../.github/workflows/ci.yml'],
  import.meta.url,
);

/**
 * Defines the suites that run real git.
 *
 * The suites sit in a config of their own because under load those runs time out in local
 * verification, and `test:integration` is CI's alone. Each test and hook is given 60 seconds.
 */
export default defineConfig({
  ...unit,
  test: {
    ...unit.test,
    coverage: { enabled: false },
    exclude: configDefaults.exclude,
    hookTimeout: 60_000,
    include: ['tests/**/*.integration.test.mts'],
    projects: undefined,
    setupFiles: [GitIsolationSetupFile],
    testTimeout: 60_000,
  },
});

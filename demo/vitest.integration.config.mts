import { configDefaults, defineConfig } from 'vitest/config';
import { GitIsolationSetupFile } from '@tooling/testing/git-environment';

import unit from './vitest.config.mts';

/**
 * Defines the suites that run real git: the fake GitHub's store over a temporary bare remote.
 */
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

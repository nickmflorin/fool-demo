import { configDefaults, defineConfig } from 'vitest/config';
import { GitIsolationSetupFile } from '@tooling/testing/git-environment';
import { maxGitTestWorkers } from '@tooling/testing/test-workers';
import { integrationInputs } from '@tooling/testing/vitest/integration-inputs';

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
    maxWorkers: maxGitTestWorkers(),
    pool: 'forks',
    projects: undefined,
    setupFiles: [GitIsolationSetupFile],
    testTimeout: 60_000,
  },
});

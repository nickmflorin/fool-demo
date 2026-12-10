import { configDefaults, defineConfig } from 'vitest/config';
import { preserveCoverageHints } from '@tooling/testing/coverage-hints';
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';
import { NetworkGuardSetupFile } from '@tooling/testing/network-guard';
import { specIsolationProjects } from '@tooling/testing/spec-isolation';
import { UnitHookTimeoutMs, UnitTestTimeoutMs } from '@tooling/testing/test-timeouts';
import { maxTestWorkers } from '@tooling/testing/test-workers';

/**
 * Defines the entry points the coverage report leaves out.
 *
 * Each `exec.mts` is the file a command or a hook runs, and the instrumentation never sees a
 * process the runner spawns.
 */
const Uncovered = [
  '**/exec.mts',
  'src/workspaces/codebase-index/**',
  'src/workspaces/scripts/codebase-index/**',
];

export default defineConfig({
  plugins: [preserveCoverageHints()],
  test: {
    coverage: {
      exclude: Uncovered,
      include: scopedCoverageInclude(['src/**/*.mts'], import.meta.url),
      provider: 'istanbul',
      reporter: ['text'],
      skipFull: true,
      thresholds: { branches: 100, functions: 100, lines: 100, statements: 100 },
    },
    environment: 'node',
    globals: true,
    hookTimeout: UnitHookTimeoutMs,
    maxWorkers: maxTestWorkers(),
    projects: specIsolationProjects({
      configUrl: import.meta.url,
      exclude: [...configDefaults.exclude, 'tests/**/*.integration.test.mts'],
      include: ['tests/**/*.test.mts'],
    }),
    setupFiles: [NetworkGuardSetupFile],
    testTimeout: UnitTestTimeoutMs,
  },
});

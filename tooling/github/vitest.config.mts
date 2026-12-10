import { configDefaults, defineConfig } from 'vitest/config';
import { preserveCoverageHints } from '@tooling/testing/coverage-hints';
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';
import { NetworkGuardSetupFile } from '@tooling/testing/network-guard';
import { specIsolationProjects } from '@tooling/testing/spec-isolation';
import { UnitHookTimeoutMs, UnitTestTimeoutMs } from '@tooling/testing/test-timeouts';
import { maxGitTestWorkers } from '@tooling/testing/test-workers';

/**
 * Defines the entry points the coverage report leaves out.
 *
 * Each `exec.mts` is the file a command or a hook runs, and the instrumentation never sees a
 * process the runner spawns.
 */
const EntryPoints = ['**/exec.mts'];

export default defineConfig({
  plugins: [preserveCoverageHints()],
  test: {
    coverage: {
      exclude: [...EntryPoints, 'src/testing/scratch-repo.mts'],
      include: scopedCoverageInclude(['src/**/*.mts'], import.meta.url),
      provider: 'istanbul',
      reporter: ['text'],
      skipFull: true,
      thresholds: { branches: 100, functions: 100, lines: 100, statements: 100 },
    },
    environment: 'node',
    globals: true,
    hookTimeout: UnitHookTimeoutMs,
    maxWorkers: maxGitTestWorkers(),
    projects: specIsolationProjects({
      configUrl: import.meta.url,
      exclude: [...configDefaults.exclude, 'tests/**/*.integration.test.mts'],
      include: ['tests/**/*.test.mts'],
    }),
    setupFiles: [NetworkGuardSetupFile],
    testTimeout: UnitTestTimeoutMs,
  },
});

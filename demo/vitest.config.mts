import { configDefaults, defineConfig } from 'vitest/config';
import { preserveCoverageHints } from '@tooling/testing/coverage-hints';
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';
import { NetworkGuardSetupFile } from '@tooling/testing/network-guard';
import { UnitHookTimeoutMs, UnitTestTimeoutMs } from '@tooling/testing/test-timeouts';
import { maxTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  plugins: [preserveCoverageHints()],
  test: {
    coverage: {
      exclude: ['**/exec.mts'],
      include: scopedCoverageInclude(
        ['scenario/**/*.mts', 'recorder/**/*.mts', 'clients/**/*.mts', 'profiles/**/*.mts', 'trouble/**/*.mts'],
        import.meta.url,
      ),
      provider: 'istanbul',
      reporter: ['text'],
      skipFull: true,
    },
    environment: 'node',
    exclude: [...configDefaults.exclude, 'tests/**/*.integration.test.mts'],
    globals: true,
    hookTimeout: UnitHookTimeoutMs,
    include: ['tests/**/*.test.mts'],
    maxWorkers: maxTestWorkers(),
    setupFiles: [NetworkGuardSetupFile],
    testTimeout: UnitTestTimeoutMs,
  },
});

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
      exclude: ['**/*.d.{cts,mts}'],
      include: scopedCoverageInclude(
        [
          'src/agents/**',
          'src/plugins/**',
          'src/support/cli/**',
          'src/support/dev/**',
          'src/support/rules/**',
        ],
        import.meta.url,
      ),
      provider: 'istanbul',
      reporter: ['text'],
      skipFull: true,
      thresholds: { branches: 100, functions: 100, lines: 100, statements: 100 },
    },
    environment: 'node',
    exclude: [...configDefaults.exclude, 'tests/**/*.integration.test.mts'],
    globals: true,
    hookTimeout: UnitHookTimeoutMs,
    include: ['tests/**/*.test.mjs', 'tests/**/*.test.mts'],
    maxWorkers: maxTestWorkers(),
    setupFiles: [NetworkGuardSetupFile],
    testTimeout: UnitTestTimeoutMs,
  },
});

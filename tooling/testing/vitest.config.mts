import { fileURLToPath } from 'node:url';

import { configDefaults, defineConfig } from 'vitest/config';

import type { CoverageHintPlugin } from './src/coverage-hints.mts';

import { preserveCoverageHints } from './src/coverage-hints.mts';
import { scopedCoverageInclude } from './src/coverage-scope.mts';
import { NetworkGuardSetupFile } from './src/network-guard.mts';
import { UnitHookTimeoutMs, UnitTestTimeoutMs } from './src/test-timeouts.mts';
import { maxTestWorkers } from './src/test-workers.mts';

/**
 * Builds the coverage-hint plugin for this package's own sources, and for nothing its suite loads.
 *
 * The suite hands `withPreservedHints` hint literals and asserts on what comes back, so a plugin
 * that rewrote the spec files first would leave every one of those assertions passing on input it
 * never transformed.
 */
const preserveSourceHints = (): CoverageHintPlugin => {
  const plugin = preserveCoverageHints();
  const sources = fileURLToPath(new URL('./src/', import.meta.url));
  return {
    ...plugin,
    transform: (code, id) => (id.startsWith(sources) ? plugin.transform(code, id) : null),
  };
};

export default defineConfig({
  plugins: [preserveSourceHints()],
  test: {
    coverage: {
      include: scopedCoverageInclude(['src/**/*.mts', 'src/**/*.cjs'], import.meta.url),
      provider: 'istanbul',
      reporter: ['text'],
      skipFull: true,
      thresholds: { branches: 100, functions: 100, lines: 100, statements: 100 },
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

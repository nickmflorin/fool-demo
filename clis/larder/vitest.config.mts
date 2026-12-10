import { defineConfig } from 'vitest/config';
import { preserveCoverageHints } from '@tooling/testing/coverage-hints';
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';
import { NetworkGuardSetupFile } from '@tooling/testing/network-guard';
import { maxTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  plugins: [preserveCoverageHints()],
  test: {
    coverage: {
      exclude: ['src/cli/exec.mts'],
      include: scopedCoverageInclude(['src/**/*.mts'], import.meta.url),
      provider: 'istanbul',
      reporter: ['text'],
      skipFull: true,
      thresholds: { branches: 100, functions: 100, lines: 100, statements: 100 },
    },
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.mts'],
    maxWorkers: maxTestWorkers(),
    setupFiles: [NetworkGuardSetupFile],
  },
});

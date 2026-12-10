import { configDefaults, defineConfig } from 'vitest/config';
import { preserveCoverageHints } from '@tooling/testing/coverage-hints';
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';
import { NetworkGuardSetupFile } from '@tooling/testing/network-guard';
import { specIsolationProjects } from '@tooling/testing/spec-isolation';
import { UnitHookTimeoutMs, UnitTestTimeoutMs } from '@tooling/testing/test-timeouts';
import { maxTestWorkers, TestWorkerPool } from '@tooling/testing/test-workers';

export default defineConfig({
  plugins: [preserveCoverageHints()],
  test: {
    coverage: {
      /* An `exec.mts` only runs the module beside it as its own process, which the instrumentation
         never sees. The files of the local-verifying entry that no spec imports orchestrate the
         real checkout, resolving its root and running git, Yarn and the checkers against it, so a
         spec cannot run one against a scratch tree. */
      exclude: [
        '**/exec.mts',
        'src/skills/local-verifying/scripts/coverage-delta/delta.mts',
        'src/skills/local-verifying/scripts/coverage-delta/vitest-runs.mts',
        'src/skills/local-verifying/scripts/lint-delta/baseline.mts',
        'src/skills/local-verifying/scripts/local-verifying/change-set.mts',
        'src/skills/local-verifying/scripts/local-verifying/checkout.mts',
        'src/skills/local-verifying/scripts/local-verifying/ci.mts',
        'src/skills/local-verifying/scripts/local-verifying/execute.mts',
        'src/skills/local-verifying/scripts/local-verifying/file-checks.mts',
        'src/skills/local-verifying/scripts/local-verifying/fingerprints.mts',
        'src/skills/local-verifying/scripts/local-verifying/fix.mts',
        'src/skills/local-verifying/scripts/local-verifying/plan-facts.mts',
        'src/skills/local-verifying/scripts/local-verifying/plan.mts',
        'src/skills/local-verifying/scripts/local-verifying/records.mts',
        'src/skills/local-verifying/scripts/local-verifying/repository-checks.mts',
        'src/skills/local-verifying/scripts/local-verifying/revalidation.mts',
        'src/skills/local-verifying/scripts/local-verifying/review.mts',
        'src/skills/local-verifying/schemas.mts',
        'src/skills/local-verifying/scripts/local-verifying/selection.mts',
        'src/skills/local-verifying/scripts/local-verifying/status.mts',
        'src/skills/local-verifying/scripts/local-verifying/types.mts',
        'src/skills/local-verifying/scripts/local-verifying/workspace-checks.mts',
      ],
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
    pool: TestWorkerPool,
    projects: specIsolationProjects({
      configUrl: import.meta.url,
      exclude: [...configDefaults.exclude, 'tests/**/*.integration.test.mts'],
      include: ['tests/**/*.test.mts'],
    }),
    setupFiles: [NetworkGuardSetupFile],
    testTimeout: UnitTestTimeoutMs,
  },
});

import { configDefaults, defineConfig } from 'vitest/config';
import { preserveCoverageHints } from '@tooling/testing/coverage-hints';
import { scopedCoverageInclude } from '@tooling/testing/coverage-scope';
import { NetworkGuardSetupFile } from '@tooling/testing/network-guard';
import { specIsolationProjects } from '@tooling/testing/spec-isolation';
import { UnitHookTimeoutMs, UnitTestTimeoutMs } from '@tooling/testing/test-timeouts';
import { maxTestWorkers } from '@tooling/testing/test-workers';

export default defineConfig({
  plugins: [preserveCoverageHints()],
  test: {
    coverage: {
      /* An `exec.mts` only runs the `main` beside it, and the runner cannot enter a process that
         exits, so the entry folder's `main.mts` carries what the suite covers. The dev-server
         guard's `main.mts` is the process shell around the holder and supervisor, each covered
         directly. The four tables are read by `@tooling/github` alone, whose suites assert what
         they select. The ledger's `testing.mts` is the fixtures its specs and `@tooling/github`'s
         build ledgers from, so the suites that use it are what exercise it. The review file
         classification's `script-strict-lines.mts` runs the TypeScript compiler, which no unit spec
         calls, so the `review-changed-files` integration spec covers it. */
      exclude: [
        '**/exec.mts',
        'src/config/{affected,annotations,commits}.mts',
        'src/dev-server/scripts/guard-dev-server/main.mts',
        'src/model/github/reviews/file-classification/script-strict-lines.mts',
        'src/model/github/reviews/ledger/testing.mts',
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
    projects: specIsolationProjects({
      configUrl: import.meta.url,
      exclude: [...configDefaults.exclude, 'tests/**/*.integration.test.mts'],
      include: ['tests/**/*.test.mts'],
    }),
    setupFiles: [NetworkGuardSetupFile],
    testTimeout: UnitTestTimeoutMs,
  },
});

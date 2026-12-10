/**
 * Runs one workspace's specs related to the changed files, measuring coverage over the sources they
 * reach. Where a scoped run cannot answer, it runs the workspace's whole suite, still measuring
 * coverage over the changed sources alone, and a workspace that does not run Vitest runs its whole
 * `test:cov`. Given named spec files instead, it runs those in place of the related specs and
 * measures no coverage.
 *
 * Arguments:
 * - `<files...>`: the changed files whose related specs run. At least one is required outside
 *   `--spec`, and none is taken with it.
 * - `--base <sha>`: the commit the change is measured against; required outside `--spec`, and not
 *   taken with it.
 * - `--workspace <name>`: the workspace whose specs run; required.
 * - `--cwd <dir>`: the directory the workspace runs in; required with `--spec`.
 * - `--spec <file>`: a spec file to run in place of the related specs, with no coverage measured;
 *   repeatable, and taken without `--base`, the files or either dependency flag.
 * - `--dependency`: marks the files as belonging to libraries the workspace depends on, so the run
 *   measures no coverage.
 * - `--dependency-file <file>`: a changed file of a library the workspace depends on, which joins
 *   the run beside the workspace's own change; repeatable.
 * - `--help`: prints the help text and exits 0 without running.
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/coverage-delta/exec.mts --base HEAD~1 \
 *   --workspace api --cwd services/api --dependency-file packages/lib/src/index.ts -- \
 *   services/api/src/app.service.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/coverage-delta/exec.mts --dependency \
 *   --base HEAD~1 --workspace api --cwd services/api -- packages/lib/src/index.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/coverage-delta/exec.mts --workspace api \
 *   --cwd services/api --spec services/api/src/app.service.spec.ts \
 *   --spec services/api/src/app.controller.spec.ts
 *
 * @example
 * node tooling/agents/src/skills/local-verifying/scripts/coverage-delta/exec.mts --help
 */
import { workTreeRootOf } from '@tooling/github/checkouts';

import { runCoverageDelta } from './delta.mts';

process.exitCode = runCoverageDelta(process.argv.slice(2), workTreeRootOf(process.cwd()));

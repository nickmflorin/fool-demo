/**
 * Checks that every compiled library another workspace depends on has been built from the sources
 * it holds now, and names each one whose `dist/` holds no file or was compiled from sources that
 * have since changed. It builds nothing: the fix it names is `yarn libs:compile:fast`.
 *
 * The comparison is by content rather than by modification time, because a `dist/` restored from
 * CI's cache or seeded into a new worktree keeps the times it was built at while the sources are
 * written at checkout, and a time comparison would report every one of them stale.
 *
 * Arguments:
 * - `<workspace>…`: limits the check to the compiled libraries those workspaces depend on.
 * - `--files <path>…`: limits it to the compiled libraries the workspaces holding those paths
 *   depend on, and checks nothing where no workspace holds one.
 *
 * @example
 * yarn libs:check
 *
 * @example
 * yarn workspace @tooling/monorepo libs:check api @agents/scanner
 *
 * @example
 * yarn libs:check --files packages/auth/src/main.tsx
 */
import { Repository } from '../../../model/index.mts';

import { main } from './main.mts';

process.exitCode = main(process.argv.slice(2), { repository: Repository.current() });

/**
 * Checks every workspace against what `docs/wiki/practices/monorepo/structure/` states it carries:
 * its root files, sources root, tsconfig bases, a compile surface that never emits, manifest
 * fields, scripts, producing task, delivery, exports, target depth, scope and dependents, that the
 * dependents every workspace lists form no cycle, that a compiled package declares no script that
 * watches, that each colon-named script it runs through bare `yarn` names the workspace that
 * declares it, and that the workspace identifiers and their properties match the root manifest.
 *
 * A workspace that does not yet meet a requirement sits on that requirement's burn-down list, which
 * only shrinks: a new workspace never joins one, and an entry leaves it in the change that fixes
 * its workspace.
 *
 * @example
 * yarn workspaces:check
 *
 * @example
 * yarn workspace @tooling/monorepo workspaces:check
 */
import { main } from './main.mts';

process.exitCode = main();

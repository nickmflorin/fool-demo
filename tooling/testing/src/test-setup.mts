/**
 * Clears git's repository-addressing variables before a tooling suite loads.
 *
 * The pre-push hook runs these suites with `GIT_DIR` set to the repository being pushed, and their
 * scratch repositories would otherwise be created inside it. Every tooling workspace lists this
 * module in its Vitest `setupFiles`, so no spec and no module under test has to remember to.
 */
import { clearRepositoryAddressing } from './git-environment.mts';

clearRepositoryAddressing(process.env);

process.env.GIT_CONFIG_NOSYSTEM = '1';
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_OPTIONAL_LOCKS = '0';

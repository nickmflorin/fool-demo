/**
 * Checks the rule library, its index and its two mirrors against each other, the plan tier against
 * its cap, the design-document directories and the rule identifiers against the tracked tree.
 *
 * @example
 * yarn rules:check
 */

import { Repository } from '@tooling/monorepo/model';

import { runRulesCheck } from './run.mts';

process.exitCode = await runRulesCheck(Repository.current());

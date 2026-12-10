/**
 * Lists every committed rule in the rule library, largest first, with what each costs a session.
 *
 * A row gives the rule's size in bytes, the tier the context budget sorts it into, the operations
 * and reviews it declares, how many representative file kinds its globs reach, and the size of its
 * wiki page. A rule `.claude/rules/` does not link loads on no read, so it is `write-only` where a
 * write or a create hands it over, `review-only` where a review applies it, as a review lens is,
 * and `hook-only` otherwise; none is counted by the budget. The command writes nothing.
 *
 * Arguments:
 * - `--top <n>`: limits the listing to the `n` largest rules.
 * - `--json`: prints the rows as a JSON array instead of the aligned table.
 *
 * @example
 * yarn rules:cost
 *
 * @example
 * yarn rules:cost --top 20
 *
 * @example
 * yarn rules:cost --json
 */

import { Repository } from '@tooling/monorepo/model';

import { rulesCostExitCode } from './command.mts';

process.exitCode = rulesCostExitCode(process.argv.slice(2), Repository.current());

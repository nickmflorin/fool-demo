/**
 * Prints or clears the session's doc-debt ledger: the declarations code-writing agents touched that
 * owe a JSDoc block or carry one their change may have made stale.
 *
 * Arguments:
 * - `--session <id>`: names the session whose ledger is read or cleared, and is required on every
 *   run.
 * - `--agent <id>`: lists only the entries that agent recorded.
 * - `--clear <agentId|all>`: removes that agent's entries, or every entry, instead of listing.
 * - `--file <path>`: limits `--clear` to the entries of that one file.
 *
 * @example
 * yarn rules:doc-debt --session 0f3c2a
 *
 * @example
 * yarn rules:doc-debt --session 0f3c2a --agent main
 *
 * @example
 * yarn rules:doc-debt --session 0f3c2a --clear a1b2c3 --file tooling/agents/src/doc-debt/ledger.mts
 *
 * @example
 * yarn rules:doc-debt --session 0f3c2a --clear all
 */
import { docDebtExitCode } from './command.mts';

process.exitCode = docDebtExitCode(process.argv.slice(2));

/**
 * Fails a pull request whose work could be capitalized when it links no milestoned issue, so the
 * ASC 350-40 evidence has a project to attribute it to.
 *
 * A milestone is the unit of capitalization in `docs/business/finance/software-capitalization.md`,
 * and a pull request reaching none is work nobody can attribute to a project: it can be neither
 * capitalized nor cleanly expensed, and lands on an exception list for someone to reconstruct
 * months later. Work that could never be capitalized is exempt, because a link on it changes no
 * number.
 *
 * The `issue-link` job in pr-issue-link.yml runs this script by path with no install, so the script
 * imports nothing outside `node:*`.
 *
 * Arguments:
 * - `<response>`: the path of the GraphQL response carrying the pull request's title, labels and
 *   closing issues; the response is read from stdin when absent.
 *
 * @example
 * node tooling/github/src/pull-requests/scripts/require-issue-link/exec.mts pr.json
 *
 * @example
 * yarn workspace @tooling/github issue-link:check < pr.json
 */
import { main } from './main.mts';

process.exitCode = await main(process.argv.slice(2), {
  error: line => process.stderr.write(`${line}\n`),
  log: line => process.stdout.write(`${line}\n`),
  stdin: process.stdin,
});

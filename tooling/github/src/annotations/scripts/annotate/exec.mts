/**
 * Publishes a linter's findings to a pull request as check-run annotations, every error and only
 * the warnings on lines the branch changed, and with `--fail-on-changed-lines` fails the run where
 * any of those findings remain.
 *
 * A workflow command (`::warning file=…`) is capped by GitHub at ten annotations per severity level
 * per step, spent in the order the linter reports, which is alphabetical by path, so a branch
 * touching one file sees ten findings from files it never opened. The Checks API takes fifty
 * annotations per request and as many requests as the findings need.
 *
 * Without the flag, every failure here is reported as a workflow warning and exits zero: the run is
 * a reporting channel beside the linter, and a defect in it must not turn a pull request red. With
 * it, the run is the gate for a linter whose repository-wide backlog would fail every pull request,
 * so it holds a branch to the findings on the lines it wrote, and it fails when it cannot read the
 * report or which lines those are rather than passing something it never saw.
 *
 * Arguments:
 * - `--eslint <path>`: reads an ESLint JSON report from that path.
 * - `--cspell <path>`: reads CSpell issue lines from that path, when `--eslint` is not given.
 * - `--name <name>`: names the check run the annotations land on, `lint findings` when absent.
 * - `--changed-lines <path>`: reads the changed lines from a changed-lines document instead of the
 *   pull request files API, for both the gate and the annotations, and with
 *   `--fail-on-changed-lines` gates a run that has no pull request number.
 * - `--fail-on-changed-lines`: exits non-zero where a finding falls on a line the branch changed,
 *   or where the report or the changed lines cannot be read. A run for no pull request is gated
 *   only with `--changed-lines`.
 * - `--no-listing`: leaves the findings out of the job log, for a report another step printed.
 *
 * @example
 * yarn workspace @tooling/github annotate --name 'lint findings (kitchen)' --eslint out.json
 *
 * @example
 * yarn workspace @tooling/github annotate --eslint out.json --no-listing
 *
 * @example
 * yarn workspace @tooling/github annotate --name 'spelling findings' --cspell out.jsonl
 *
 * @example
 * yarn workspace @tooling/github annotate --cspell out.jsonl --fail-on-changed-lines
 *
 * @example
 * yarn workspace @tooling/github annotate --eslint out.json \
 *   --changed-lines .cache/changed-lines.json --fail-on-changed-lines
 */
import { main } from './main.mts';

process.exitCode = await main();

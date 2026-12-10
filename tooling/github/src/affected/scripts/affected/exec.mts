/**
 * Selects the CI jobs a change affects, or the affected workspaces, from the `workspace:*` graph
 * the manifests declare rather than from a copy of it transcribed into ci.yml.
 *
 * ci.yml's `changes` job runs it by path with no install, since it gates every other job. So it
 * imports nothing outside `node:*` but the git runner and the affected tables, by relative path,
 * which import nothing outside `node:*` either.
 *
 * Arguments:
 * - `--base <ref>`: diffs against that ref rather than `BASE_REF`, or `origin/main` when unset.
 * - `--files <path>…`: takes the changed files as given rather than reading them from git.
 * - `--workspaces`: prints the affected workspace names, one per line, instead of the jobs.
 * - `--event <name>`: the GitHub event the selection is for, rather than `GITHUB_EVENT_NAME`.
 * - `--draft <true|false>`: whether the pull request is a draft, rather than `PR_DRAFT`.
 * - `--action <name>`: the pull request's event action, rather than `PR_ACTION`.
 * - `--full <true|false>`: whether the pull request carries `ci:full`, rather than `PR_FULL`.
 * - `--passed-checks <json>`: the check-run names that passed on the pull request's runs since its
 *   newest run that did not pass, as a JSON array, rather than `PR_PASSED_CHECKS`.
 * - `--github`: appends the selection and the legs of the `tooling` and `integration` jobs to the
 *   file `GITHUB_OUTPUT` names, as step outputs.
 *
 * @example
 * yarn workspace @tooling/github affected --base origin/main
 *
 * @example
 * yarn workspace @tooling/github affected --event pull_request --draft true --files docs/a.md
 *
 * @example
 * yarn workspace @tooling/github affected --event pull_request --action synchronize --full true
 *
 * @example
 * node tooling/github/src/affected/scripts/affected/exec.mts --github
 *
 * @example
 * node tooling/github/src/affected/scripts/affected/exec.mts --workspaces \
 *   --files packages/recipes/src/index.ts
 */
import { main } from './main.mts';

main(process.argv.slice(2), process.env);

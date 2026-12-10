/**
 * Syncs a design plan with the work that has landed: prints what it leaves open, audits an edit to
 * it, or reports a judged run and writes the run's verdicts into the plan's pages.
 *
 * Arguments:
 *
 * - `<mode>`: `left` prints what the plan leaves open, `audit` checks the working tree's edits to
 *   the plan, `report` takes a run one step toward its report and is run again with the same
 *   `--run` until it asks for no more agents, and `sync` writes a full run's verdicts into the
 *   plan's pages.
 * - `<plan>`: the repository path of the plan folder or file.
 * - `--run <dir>`: the absolute directory outside the checkout that holds the run, which `report`
 *   and `sync` require.
 * - `--base <ref>`: the ref the plan and the code are judged at, `origin/main` where it is not
 *   given and no run records one. A recorded run refuses another value.
 * - `--full`: makes `report` judge every unticked item against the code and refute each proposed
 *   tick, and `sync` accepts only a run reported this way.
 * - `--page <phase or page>`: narrows the plan to a phase number or a page, and may be repeated.
 *   A set that selects no work page is refused. A recorded run refuses another set of values, and
 *   reads a zero-padded and an unpadded phase number, such as `09` and `9`, as the same value.
 * - `--ticked <suspect|all|none>`: which ticked items a run judges, `suspect` where a new run is
 *   not given it. A recorded run refuses another value.
 *
 * @example
 * yarn workspace @tooling/agents docs-syncing-plan left \
 *   docs/engineering-journal/plans/1793326779-rule-loading --page 9
 *
 * @example
 * yarn workspace @tooling/agents docs-syncing-plan audit \
 *   docs/engineering-journal/plans/1793326779-rule-loading --base origin/main
 *
 * @example
 * yarn workspace @tooling/agents docs-syncing-plan report \
 *   docs/engineering-journal/plans/1793326779-rule-loading --run /tmp/plan-report --ticked all
 *
 * @example
 * yarn workspace @tooling/agents docs-syncing-plan report \
 *   docs/engineering-journal/plans/1793326779-rule-loading --run /tmp/plan-sync --full
 *
 * @example
 * yarn workspace @tooling/agents docs-syncing-plan sync \
 *   docs/engineering-journal/plans/1793326779-rule-loading --run /tmp/plan-sync
 */
import { DateTime } from 'luxon';
import { workTreeRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { PlanDateSchema } from '@tooling/monorepo/model';

import { main } from './main.mts';

const CheckoutRoot = workTreeRootOf(process.cwd());

process.exitCode = main(process.argv.slice(2), {
  date: PlanDateSchema.parse(DateTime.now().toISODate()),
  git: GitClient.at({ cwd: CheckoutRoot }),
  github: GitHubClient.at({ cwd: CheckoutRoot }),
  root: CheckoutRoot,
});

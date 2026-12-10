/**
 * Generates the check, scope and default tables of
 * `docs/wiki/reference/workflows/checks/schedule/index.md` from the check catalog in
 * `tooling/monorepo/src/config/checks.mts` and the committed `checks.config.mts`, and formats the
 * page.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when a table lacks a row its source declares, holds a row
 *   the source does not, or differs from what would be generated in any other way.
 *
 * @example
 * yarn docs:check-schedule
 *
 * @example
 * yarn docs:check-schedule:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { syncRegion } from '@tooling/docs/regions';
import { CheckTools, CheckTriggers, CommandChecks } from '@tooling/monorepo/config/checks';
import { GeneratedPageId, GeneratedPages } from '@tooling/monorepo/config/pages';
import { Repository } from '@tooling/monorepo/model';

import { renderChecksTable, renderDefaultsTable, renderScopesTable } from './tables.mts';

const SchedulePage = GeneratedPages.get(GeneratedPageId.CheckSchedule);

const NoLocalConfig = '.no-local-checks-config.mts';

const { schedule, scopes } = await Repository.current().checkSettings({
  env: { CHECKS_LOCAL_CONFIG: Repository.current().resolve(NoLocalConfig) },
  mainCheckoutRoot: null,
});
const check = process.argv.includes('--check');
const source = 'checks.config.mts and the check catalog';
const regions = [
  { body: renderChecksTable(), expectedKeys: CheckTools, region: SchedulePage.regions.checks },
  {
    body: renderScopesTable(scopes),
    expectedKeys: CommandChecks,
    region: SchedulePage.regions.scopes,
  },
  {
    body: renderDefaultsTable(schedule),
    expectedKeys: CheckTriggers,
    region: SchedulePage.regions.defaults,
  },
];
let failed = false;
for (const { region, ...rendering } of regions) {
  const outcome = await syncRegion({
    check,
    page: GeneratedPageId.CheckSchedule,
    region,
    render: () => ({ ...rendering, source }),
    repository: Repository.current(),
  });
  failed ||= outcome.code === 1;
  for (const message of outcome.messages) {
    stdout.log(message);
  }
}
process.exitCode = failed ? 1 : 0;

/**
 * Generates the registration tables of `docs/wiki/reference/ai/settings/hooks/index.md` from the
 * hooks `.claude/settings.json` registers and the hooks `.claude/agents/*.md` frontmatter declares,
 * and formats the page.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when a registration lacks a row, a row has no
 *   registration, or the page differs from what would be generated in any other way.
 *
 * @example
 * yarn docs:hooks
 *
 * @example
 * yarn docs:hooks:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { syncRegion } from '@tooling/docs/regions';
import { GeneratedPageId, GeneratedPages } from '@tooling/monorepo/config/pages';
import { Paths } from '@tooling/monorepo/config/paths';
import { Repository } from '@tooling/monorepo/model';

import { renderAgentHooksTable, renderRegistrationsTable } from './tables.mts';

const HooksPage = GeneratedPages.get(GeneratedPageId.Hooks);

const repository = Repository.current();
const agentRegistrations = repository.agents.flatMap(agent => agent.hookRegistrations);
const keys = [...new Set(repository.settings.committed.hookRegistrations.map(({ key }) => key))];
const agentKeys = [...new Set(agentRegistrations.map(({ key }) => key))];
const check = process.argv.includes('--check');
const outcomes = [];
try {
  outcomes.push(
    await syncRegion({
      check,
      page: GeneratedPageId.Hooks,
      region: HooksPage.regions.registrations,
      render: () => ({
        body: renderRegistrationsTable(repository.settings.committed.hookRegistrations),
        expectedKeys: keys,
        source: `${Paths.claude.settings.path} (${keys.length} registrations)`,
      }),
      repository,
    }),
    await syncRegion({
      check,
      page: GeneratedPageId.Hooks,
      region: HooksPage.regions.agentHooks,
      render: () => ({
        body: renderAgentHooksTable(agentRegistrations),
        expectedKeys: agentKeys,
        source: `${Paths.agents.path} (${agentKeys.length} agent registrations)`,
      }),
      repository,
    }),
  );
} catch (error) {
  stdout.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
for (const outcome of outcomes) {
  for (const message of outcome.messages) {
    stdout.log(message);
  }
}
process.exitCode = process.exitCode === 1 || outcomes.some(outcome => outcome.code === 1) ? 1 : 0;

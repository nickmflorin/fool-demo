/**
 * Generates `docs/wiki/reference/ai/rule-scope.md`, every ESLint rule some workspace enables
 * grouped by what an agent does about it while writing, and formats it.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when the committed page differs from what would be
 *   generated.
 *
 * @example
 * yarn docs:rule-scope
 *
 * @example
 * yarn docs:rule-scope:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { syncGeneratedPage } from '@tooling/docs/regions';
import { GeneratedPageId } from '@tooling/monorepo/config/pages';
import { Repository } from '@tooling/monorepo/model';

import { render } from './page.mts';
import { scopedRules } from './scope.mts';

const repository = Repository.current();
const rules = await scopedRules(repository);
const outcome = await syncGeneratedPage({
  check: process.argv.includes('--check'),
  page: GeneratedPageId.RuleScope,
  rendered: render(rules),
  repository,
  source: `the catalog (${rules.length} rules)`,
});
stdout.log(outcome.message);
process.exitCode = outcome.code;

/**
 * Generates `docs/wiki/reference/ai/settings/hooks/overrides.md` from the override registry the
 * hooks read, and formats it.
 *
 * Arguments:
 * - `--check`: writes nothing, and fails when the committed page differs from what would be
 *   generated.
 *
 * @example
 * yarn docs:hook-overrides
 *
 * @example
 * yarn docs:hook-overrides:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { syncGeneratedPage } from '@tooling/docs/regions';
import { GeneratedPageId } from '@tooling/monorepo/config/pages';
import { Overrides } from '@tooling/monorepo/config/settings';

import { render } from './render.mts';

const outcome = await syncGeneratedPage({
  check: process.argv.includes('--check'),
  page: GeneratedPageId.HookOverrides,
  rendered: render(),
  source: `the registry (${Overrides.length} variables)`,
});
stdout.log(outcome.message);
process.exitCode = outcome.code;

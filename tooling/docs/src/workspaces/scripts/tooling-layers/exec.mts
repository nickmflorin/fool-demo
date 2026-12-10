/**
 * Generates `docs/wiki/reference/architecture/tooling-layers.md` from the tooling manifests.
 *
 * Which tooling package may depend on which is declared once, as each tooling manifest's
 * `workspace.dependents`, so the page that draws the graph is rendered from those declarations, and
 * the layers it draws them in are derived from them, rather than restated by hand.
 *
 * Arguments:
 * - `--check`: fails when the committed page differs from what the manifests generate, and writes
 *   nothing.
 *
 * @example
 * yarn docs:layers
 *
 * @example
 * yarn docs:layers:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { runValidator } from '@tooling/lib/validator';
import { GeneratedPageId } from '@tooling/monorepo/config/pages';
import { Repository } from '@tooling/monorepo/model';

import { syncGeneratedPage } from '../../../regions/index.mts';

import { dependentsMapOf, renderToolingLayers } from './render.mts';

const { defects, packages } = dependentsMapOf(Repository.current().workspaces);
const defectCode = runValidator({
  errors: defects,
  summary: () =>
    'Declare workspace.dependents as a list of workspace names in each tooling manifest named ' +
    'above, keep the lists free of cycles, and re-run. The list is argued in ' +
    'docs/wiki/practices/monorepo/dependencies/dependents.md.',
});
process.exitCode = defectCode;
if (defectCode === 0) {
  const outcome = await syncGeneratedPage({
    check: process.argv.includes('--check'),
    page: GeneratedPageId.ToolingLayers,
    rendered: renderToolingLayers(packages),
    source: `the tooling manifests (${packages.length} packages)`,
  });
  stdout.log(outcome.message);
  process.exitCode = outcome.code;
}

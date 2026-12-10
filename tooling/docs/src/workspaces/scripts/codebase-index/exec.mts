/**
 * Generates `docs/wiki/reference/codebase-index.md` from the manifests.
 *
 * The page stands in for a hand-maintained structure tree, which goes stale silently: a package can
 * move and leave its old path listed for months, because keeping a tree current is somebody's
 * memory rather than a build step.
 *
 * Arguments:
 * - `--check`: fails when the committed page differs from what the manifests generate, and writes
 *   nothing.
 *
 * @example
 * yarn docs:index
 *
 * @example
 * yarn docs:index:check
 */
import { stdout } from '@larder/node-lib/output/stdout';
import { runValidator } from '@tooling/lib/validator';
import { GeneratedPageId } from '@tooling/monorepo/config/pages';
import { Repository } from '@tooling/monorepo/model';

import { syncGeneratedPage } from '../../../regions/index.mts';
import { discover, readWorkspaces } from '../../codebase-index/index.mts';

import { render, renderDefects } from './render.mts';
import { subtypeTableDefects } from './subtype-tables.mts';

const workspaces = readWorkspaces(Repository.current());
const packages = discover(workspaces);
const defectCode = runValidator({
  errors: [...renderDefects(packages, workspaces), ...subtypeTableDefects()],
  summary: () =>
    'Fix each package or page named above and re-run. A discovery miss is a blind spot in the ' +
    'walk rather than in the declaration, and the workspace sub-types are ' +
    'tooling/monorepo/src/config/monorepo.mts, which the tables in the model and taxonomy pages ' +
    'state by hand.',
});
process.exitCode = defectCode;
if (defectCode === 0) {
  const outcome = await syncGeneratedPage({
    check: process.argv.includes('--check'),
    page: GeneratedPageId.CodebaseIndex,
    rendered: render(packages),
    source: `the manifests (${packages.length} packages)`,
  });
  stdout.log(outcome.message);
  process.exitCode = outcome.code;
}

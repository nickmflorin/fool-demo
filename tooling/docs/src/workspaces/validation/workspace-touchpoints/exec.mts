/**
 * Checks that every tracked file naming several workspace directories has a row or an entry on the
 * adding-a-workspace reference page.
 *
 * The page lists the files a new workspace is added to by hand. A file that lists workspaces and
 * has no row reads as a file nobody has to touch, so nothing short of this check reports it.
 *
 * @example
 * yarn docs:touchpoints:check
 */
import { trackedRegularFiles } from '@tooling/github/git';
import { runValidator } from '@tooling/lib/validator';
import { Paths } from '@tooling/monorepo/config/paths';
import { Repository } from '@tooling/monorepo/model';

import {
  MinimumNamedWorkspaces,
  touchpointsOf,
  trackedTextOf,
  uncoveredTouchpoints,
} from './check.mts';

const repository = Repository.current();
const touchpoints = touchpointsOf({
  files: trackedRegularFiles(repository.root).flatMap(
    path => trackedTextOf({ path, repository }) ?? [],
  ),
  repository,
});
process.exitCode = runValidator({
  errors: uncoveredTouchpoints({ repository, touchpoints }).map(
    path =>
      `${path} names ${MinimumNamedWorkspaces} or more workspace directories and has no row or ` +
      `entry in ${Paths.docs.references.monorepo['adding-a-workspace'].path}.`,
  ),
  success:
    `Every file naming ${MinimumNamedWorkspaces} or more workspace directories has a row ` +
    `(${touchpoints.length} files)`,
  summary: count =>
    `${count} file(s) list workspaces without a row. Add a row where a new workspace joins the ` +
    'file, or an entry under "Surfaces That Take No Entry" where it does not.',
});

/**
 * Generates the module that declares the workspace identifiers from the root manifest.
 *
 * @example
 * yarn workspace @tooling/monorepo workspaces:ids
 */
import { writeFileSync } from 'node:fs';

import { Paths } from '../../../config/paths.mts';
import { WorkspaceId } from '../../../config/workspaces.mts';
import { Repository } from '../../../model/index.mts';

import { renderWorkspaceIds } from './render.mts';

const repository = Repository.current();

writeFileSync(
  repository.resolve(Paths.workspaces[WorkspaceId.ToolingMonorepo]['workspace-ids']),
  renderWorkspaceIds(repository.workspaces),
);

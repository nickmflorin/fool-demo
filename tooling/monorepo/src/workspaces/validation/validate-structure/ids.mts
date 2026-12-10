import type { IRepository } from '../../../model/index.mts';

import {
  agentNames,
  idModuleErrors,
  IdModulePaths,
  renderAgentIds,
  renderSkillIds,
  skillNames,
} from '../../../claude/id-modules.mts';

const Remedy =
  'regenerate WorkspaceId with `yarn workspace @tooling/monorepo workspaces:ids` and match ' +
  'WorkspacePropertiesById to the manifests';

/**
 * Lists every way the workspace identifiers and their properties differ from the workspaces the
 * root manifest lists: a listed workspace they do not describe as it is, and an identifier no
 * listed workspace answers to.
 */
export const checkWorkspaceIds = (
  repository: Pick<IRepository, 'staleWorkspaces' | 'unlistedIds'>,
): string[] => [
  ...repository.staleWorkspaces.map(
    workspace => `${workspace.name}: its identifier or properties differ from it; ${Remedy}`,
  ),
  ...repository.unlistedIds.map(
    id => `${id}: WorkspaceId declares a workspace the root manifest does not list; ${Remedy}`,
  ),
];

/**
 * Lists the ways the skill identifiers differ from the committed skills on disk.
 */
export const checkSkillIds = (
  repository: Pick<IRepository, 'committedSkills' | 'resolve'>,
): string[] =>
  idModuleErrors(repository, {
    name: 'SkillId',
    path: IdModulePaths.skill,
    render: () => renderSkillIds(skillNames(repository)),
    subject: 'skills',
  });

/**
 * Lists the ways the agent identifiers differ from the committed agent definitions on disk.
 */
export const checkAgentIds = (
  repository: Pick<IRepository, 'committedAgents' | 'resolve'>,
): string[] =>
  idModuleErrors(repository, {
    name: 'AgentId',
    path: IdModulePaths.agent,
    render: () => renderAgentIds(agentNames(repository)),
    subject: 'agents',
  });

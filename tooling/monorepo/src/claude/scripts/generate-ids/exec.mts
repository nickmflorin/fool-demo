/**
 * Generates the modules that declare the rule, skill and agent identifiers from the tracked files.
 *
 * @example
 * yarn workspace @tooling/monorepo claude:ids
 */
import { writeFileSync } from 'node:fs';

import { Paths } from '../../../config/paths.mts';
import { RuleIdKeys } from '../../../config/rules.mts';
import { WorkspaceId } from '../../../config/workspaces.mts';
import { Repository } from '../../../model/index.mts';
import {
  agentNames,
  committedRuleStems,
  IdModulePaths,
  renderAgentIds,
  renderRuleIds,
  renderSkillIds,
  skillNames,
} from '../../id-modules.mts';

const repository = Repository.current();

const rewrite = (path: string, text: string): void => {
  writeFileSync(repository.resolve(Paths.workspaces[WorkspaceId.ToolingMonorepo].join(path)), text);
};

rewrite(IdModulePaths.rule, renderRuleIds(committedRuleStems(repository), RuleIdKeys));

rewrite(IdModulePaths.skill, renderSkillIds(skillNames(repository)));

rewrite(IdModulePaths.agent, renderAgentIds(agentNames(repository)));

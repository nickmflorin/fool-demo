import { defineRegistry } from '@larder/node-lib/registry';

import { SkillId, WorkspaceId } from './generated/index.mts';
import { Paths } from './paths.mts';

export { SkillId } from './generated/index.mts';

/**
 * Defines the identifiers of the skills some code names at run time, which are the ones
 * {@link ClaudeSkills} holds.
 */
const NamedSkillIds = Object.freeze({
  LocalVerifying: SkillId.LocalVerifying,
  PrPeerReviewing: SkillId.PrPeerReviewing,
  PrReviewing: SkillId.PrReviewing,
  PrSelfReviewing: SkillId.PrSelfReviewing,
} as const);

/**
 * Defines the skills some code names at run time, each with the module that carries out what the
 * skill asks for, where one does.
 *
 * A skill with no engine is followed by the session alone, and the code that names it checks the
 * skill's own text rather than running it.
 */
export const ClaudeSkills = defineRegistry(NamedSkillIds, [
  {
    engine: Paths.workspaces[WorkspaceId.ToolingAgents].skills['local-verifying'],
    id: SkillId.LocalVerifying,
  },
  { engine: null, id: SkillId.PrPeerReviewing },
  { engine: null, id: SkillId.PrReviewing },
  { engine: null, id: SkillId.PrSelfReviewing },
]);

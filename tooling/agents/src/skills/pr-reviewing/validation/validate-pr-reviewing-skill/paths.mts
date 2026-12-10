import { AgentId } from '@tooling/monorepo/config/agents';
import { Paths } from '@tooling/monorepo/config/paths';
import { SkillId } from '@tooling/monorepo/config/skills';

/**
 * Defines the files the review procedure is split across, the router first.
 */
export const ProcedurePaths = [
  Paths.skills[SkillId.PrReviewing].definition.path,
  Paths.agents[AgentId.PrReviewer].path,
  Paths.skills[SkillId.PrPeerReviewing].definition.path,
  Paths.skills[SkillId.PrSelfReviewing].definition.path,
] as const;

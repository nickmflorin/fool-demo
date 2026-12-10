import type { IAgentTierSet } from './types.mts';
import type { AgentTierRequest, AgentTiers } from '../../config/agents.mts';

import { isAgentModel } from '../../config/agents.mts';
import { Model } from '../base/index.mts';

/**
 * Admits or refuses a subagent's model and effort against one {@link AgentTiers}, whether an agent
 * definition declares them or they are the default tiers.
 */
export class AgentTierSet extends Model<AgentTiers> implements IAgentTierSet {
  public admits({ effort, model }: AgentTierRequest): boolean {
    if (!isAgentModel(model) || !Object.hasOwn(this.raw.models, model)) {
      return false;
    }
    return this.raw.models[model]?.some(level => level === effort) ?? false;
  }
}

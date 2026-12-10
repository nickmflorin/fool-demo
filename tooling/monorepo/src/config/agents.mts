export { AgentId } from './generated/index.mts';

/**
 * Defines the root files whose movement the check planner would otherwise read as reaching every
 * workspace.
 */
export const RootChangeInputs = ['.yarnrc.yml', 'package.json', 'yarn.lock'] as const;

/**
 * Defines one of the root manifests the planner fingerprints.
 */
export type RootChangeInput = (typeof RootChangeInputs)[number];

/**
 * Defines how far a change to a root manifest reaches: every workspace, or none of them.
 */
export const RootReach = Object.freeze({ All: 'all', None: 'none' } as const);

/**
 * Defines what a root manifest's change selects.
 */
export type RootReach = (typeof RootReach)[keyof typeof RootReach];

export const RootReaches = Object.values(RootReach);

/**
 * Defines the model aliases the Agent tool's `model` argument takes, every one of which may key an
 * agent definition's `models`.
 */
export const AgentModel = Object.freeze({
  Fable: 'fable',
  Haiku: 'haiku',
  Opus: 'opus',
  Sonnet: 'sonnet',
} as const);

export type AgentModel = (typeof AgentModel)[keyof typeof AgentModel];

/**
 * Defines every {@link AgentModel}, in declaration order.
 */
export const AgentModels = Object.values(AgentModel);

/**
 * Narrows a value to an {@link AgentModel}.
 */
export const isAgentModel = (value: unknown): value is AgentModel =>
  AgentModels.includes(value as AgentModel);

/**
 * Defines the effort levels a subagent call can name in its `effort` argument.
 */
export const AgentEffort = Object.freeze({
  High: 'high',
  Low: 'low',
  Max: 'max',
  Medium: 'medium',
  Xhigh: 'xhigh',
} as const);

export type AgentEffort = (typeof AgentEffort)[keyof typeof AgentEffort];

/**
 * Defines every {@link AgentEffort}, in declaration order.
 */
export const AgentEfforts = Object.values(AgentEffort);

/**
 * Narrows a value to an {@link AgentEffort}.
 */
export const isAgentEffort = (value: unknown): value is AgentEffort =>
  AgentEfforts.includes(value as AgentEffort);

/**
 * Defines the value an agent definition's `models` gives a model in place of listing every
 * {@link AgentEffort}.
 */
export const AgentEffortsAll = 'all';

/**
 * Defines a model and an effort a subagent runs on together.
 */
export interface AgentTierPair {
  readonly effort: AgentEffort;
  readonly model: AgentModel;
}

/**
 * Defines the model and effort a subagent call will run on, as the call or its agent definition
 * names them.
 */
export interface AgentTierRequest {
  readonly effort: string;
  readonly model: string;
}

/**
 * Defines the models and efforts a subagent may run on, as an agent definition's `models` declares
 * them, with every `all` already resolved to its effort levels.
 */
export interface AgentTiers {
  readonly models: Readonly<Partial<Record<AgentModel, readonly AgentEffort[]>>>;
}

/**
 * Defines the subagent types the tier gate never judges.
 *
 * An Explore subagent is gated by the `prefer-haiku-explore` hook instead. A fork runs on the
 * dispatching session's model, and the Agent tool ignores a model override on it, so a fork has no
 * tier to admit or deny.
 */
export const UngatedSubagentType = Object.freeze({
  Explore: 'Explore',
  Fork: 'fork',
} as const);

export type UngatedSubagentType = (typeof UngatedSubagentType)[keyof typeof UngatedSubagentType];

/**
 * Defines every {@link UngatedSubagentType}, in declaration order.
 */
export const UngatedSubagentTypes = Object.values(UngatedSubagentType);

/**
 * Narrows a value to an {@link UngatedSubagentType}.
 */
export const isUngatedSubagentType = (value: unknown): value is UngatedSubagentType =>
  UngatedSubagentTypes.includes(value as UngatedSubagentType);

/**
 * Defines the subagent type a call runs as when it names none, which has no agent definition to pin
 * a tier.
 */
export const GeneralPurposeSubagentType = 'general-purpose';

/**
 * Defines the subagent types the tier gate refuses whatever model and effort the call names.
 *
 * Neither type has a definition to pin its tier, so a call that omits a model or an effort inherits
 * the session's, and both carry every tool with nothing narrowing the task.
 */
export const RefusedSubagentType = Object.freeze({
  Claude: 'claude',
  GeneralPurpose: GeneralPurposeSubagentType,
} as const);

export type RefusedSubagentType = (typeof RefusedSubagentType)[keyof typeof RefusedSubagentType];

const RefusedSubagentTypes = Object.values(RefusedSubagentType);

/**
 * Narrows a value to a {@link RefusedSubagentType}.
 */
export const isRefusedSubagentType = (value: unknown): value is RefusedSubagentType =>
  RefusedSubagentTypes.includes(value as RefusedSubagentType);

/**
 * Defines the tiers the gate holds a subagent type to where this repository has no agent definition
 * for it, such as a plugin's agent.
 */
export const DefaultAgentTiers = Object.freeze({
  models: {
    [AgentModel.Opus]: [AgentEffort.Low, AgentEffort.Medium],
    [AgentModel.Sonnet]: [AgentEffort.Low, AgentEffort.Medium],
  },
} as const satisfies AgentTiers);

/**
 * Defines the pair the gate names for a subagent type with no agent definition in this repository,
 * and for `worker` where its own definition is missing or invalid.
 */
export const DefaultAgentTierFallback = Object.freeze({
  effort: AgentEffort.Medium,
  model: AgentModel.Sonnet,
} as const satisfies AgentTierPair);

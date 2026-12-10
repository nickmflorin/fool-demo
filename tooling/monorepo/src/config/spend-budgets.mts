import { AgentId } from './generated/index.mts';

/**
 * Defines the most one dispatch of an agent may spend, in tokens read and seconds of wall time,
 * before the dispatch is reported as over budget.
 */
export interface AgentSpendBudget {
  readonly readTokens: number;
  readonly wallSeconds: number;
}

/**
 * Defines the spend budget of an agent type {@link AgentSpendBudgets} does not name.
 *
 * Its figures are twice the measured 90th percentile of one dispatch's spend in recorded sessions,
 * because a budget at the 90th percentile itself is exceeded by about one dispatch in ten.
 */
export const DefaultAgentSpendBudget = Object.freeze({
  readTokens: 13_000_000,
  wallSeconds: 720,
} as const satisfies AgentSpendBudget);

/**
 * Defines the spend budget of each agent type that has one of its own.
 *
 * Each figure is twice the measured 90th percentile of one dispatch's spend for that agent type in
 * recorded sessions.
 */
export const AgentSpendBudgets = Object.freeze({
  [AgentId.LocalVerifier]: { readTokens: 4_400_000, wallSeconds: 440 },
  [AgentId.PlannedCodeWriter]: { readTokens: 24_000_000, wallSeconds: 1_340 },
  [AgentId.PrFindingRefuter]: { readTokens: 1_980_000, wallSeconds: 132 },
  [AgentId.ProseWriter]: { readTokens: 4_400_000, wallSeconds: 380 },
  [AgentId.PrReviewer]: { readTokens: 50_000_000, wallSeconds: 1_980 },
  [AgentId.TestWriter]: { readTokens: 10_800_000, wallSeconds: 520 },
  [AgentId.Worker]: { readTokens: 14_800_000, wallSeconds: 960 },
} as const satisfies Partial<Record<AgentId, AgentSpendBudget>>);

/**
 * Defines the spend budget figures for an orchestrating dispatch, one that launched agents of its
 * own of a type outside {@link DispatchLimitExemptAgentTypes}.
 *
 * Its figures are twice the measured 90th percentile of one orchestrating dispatch's spend in
 * recorded sessions, with waits removed. An orchestrator spends tokens on every launch's
 * notification and hand-back, so the per-type budgets do not fit it.
 */
export const OrchestratorSpendBudget = Object.freeze({
  readTokens: 86_500_000,
  wallSeconds: 5_110,
} as const satisfies AgentSpendBudget);

/**
 * Defines how many agents a session may dispatch between commits before each further launch is
 * flagged.
 */
export const DispatchesSinceCommitLimit = 8;

/**
 * Defines the agent types whose launches the dispatch limit does not count and that do not move a
 * dispatch onto {@link OrchestratorSpendBudget}.
 */
export const DispatchLimitExemptAgentTypes = Object.freeze([
  'Explore',
  'feedback-triager',
  'pr-finding-refuter',
  'pr-lens-reviewer',
  'pr-reviewer',
  'pr-rule-reviewer',
] as const);

/**
 * Defines an agent type whose launches the dispatch limit does not count and that do not move a
 * dispatch onto {@link OrchestratorSpendBudget}.
 */
export type DispatchLimitExemptAgentType = (typeof DispatchLimitExemptAgentTypes)[number];

/**
 * Narrows a value to an agent type whose launches the dispatch limit does not count and that do not
 * move a dispatch onto {@link OrchestratorSpendBudget}.
 */
export const isDispatchLimitExemptAgentType = (
  value: unknown,
): value is DispatchLimitExemptAgentType =>
  DispatchLimitExemptAgentTypes.includes(value as DispatchLimitExemptAgentType);

/**
 * Defines the context size, in tokens, past which a further message to a subagent is flagged in
 * favor of dispatching a fresh agent.
 *
 * The figure is a developer's decision rather than one derived from measured sessions.
 */
export const ResumeContextCeiling = 200_000;

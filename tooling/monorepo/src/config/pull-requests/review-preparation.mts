import { ReviewReaderRole } from '../../model/github/reviews/preparation/constants.mts';
import { AgentId } from '../generated/agent-ids.mts';

/**
 * Defines the path prefixes of the code that classifies a review's files and bundles its rule
 * corpora.
 */
export const ReviewBundlerSourcePrefixes = Object.freeze([
  'tooling/agents/src/rules/',
  'tooling/monorepo/src/config/review-selection.mts',
  'tooling/monorepo/src/config/rules.mts',
  'tooling/monorepo/src/model/github/reviews/classifications/',
  'tooling/monorepo/src/model/github/reviews/file-classification/',
  'tooling/monorepo/src/model/rules/',
] as const);

/**
 * Defines the agent type each reader role of a review is dispatched as.
 */
export const ReviewReaderAgents = Object.freeze({
  [ReviewReaderRole.Lead]: AgentId.PrReviewer,
  [ReviewReaderRole.Lens]: AgentId.PrLensReviewer,
  [ReviewReaderRole.Slice]: AgentId.PrRuleReviewer,
  [ReviewReaderRole.Tests]: AgentId.PrRuleReviewer,
} as const satisfies Record<ReviewReaderRole, AgentId>);

/**
 * Defines every agent type a review dispatches whose report the review reads.
 */
export const ReviewAgentIds = Object.freeze([
  AgentId.FeedbackTriager,
  AgentId.PrFindingRefuter,
  AgentId.PrLensReviewer,
  AgentId.PrReviewer,
  AgentId.PrRuleReviewer,
] as const satisfies readonly AgentId[]);

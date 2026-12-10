import type { AgentModel } from '../../config/agents.mts';

import { isAgentModel } from '../../config/agents.mts';

/**
 * Defines the characters a model id is split on to find its family word.
 *
 * Model ids come from outside the repository in several shapes: Anthropic API ids
 * (`claude-opus-4-7`), Bedrock ids with an `anthropic.` or `us.` prefix and a `-v1:0` suffix, and
 * Vertex ids ending in `@<date>`. Splitting on `-`, `.` and `@` finds the family word in each.
 */
const ModelIdSeparator = /[-.@]/;

/**
 * Reads the model tier a model id names, or null where it names none.
 *
 * Claude Code writes `<synthetic>` as the model of messages the harness produces itself, so an id
 * with no family word is a normal input and not a malformed one.
 */
export const agentModelOf = (modelId: null | string): AgentModel | null =>
  modelId?.split(ModelIdSeparator).find(isAgentModel) ?? null;

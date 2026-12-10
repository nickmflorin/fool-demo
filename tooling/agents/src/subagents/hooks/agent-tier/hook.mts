import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { Hook } from '@tooling/lib/claude-hooks';
import {
  advice,
  approvalPrompt,
  denial,
  field,
  settingOr,
  stringField,
} from '@tooling/lib/claude-hooks';
import type { AgentTierRequest } from '@tooling/monorepo/config/agents';
import {
  AgentId,
  DefaultAgentTierFallback,
  DefaultAgentTiers,
  GeneralPurposeSubagentType,
  isRefusedSubagentType,
  isUngatedSubagentType,
} from '@tooling/monorepo/config/agents';
import { AgentDefinition, AgentTierSet, SessionTranscript } from '@tooling/monorepo/model';

interface DefinitionForOptions {
  readonly checkoutRoot: string;
}

interface OverTierRefusalOptions {
  /**
   * Whether the type's agent definition pins the pair, which Claude Code applies to a call that
   * leaves out `model` and `effort`, so only then does the refusal offer leaving both out.
   */
  readonly isPinned: boolean;
  readonly remedy: AgentTierRequest;
}

interface DefinitionRefusalOptions {
  readonly checkoutRoot: string;
  readonly subagentType: string;
  readonly toolInput: unknown;
}

interface AgentTierDecision {
  readonly kind: 'ask' | 'deny';
  readonly reason: string;
}

interface AgentTierDecisionOptions {
  readonly hasDeveloperNamed?: (terms: readonly string[]) => boolean;
}

interface AgentTierRefusal {
  readonly named: readonly string[];
  readonly raise: null | string;
  readonly reason: string;
}

const RaiseToken = /# tier-raise-ok\s*$/;

const RuleReference = 'The rule is .claude/rules/workflow/subagent-dispatch.md.';

const DefaultTierSet = new AgentTierSet(DefaultAgentTiers);

const pinOf = (holder: unknown, key: string): string | undefined => {
  const value = field(holder, key);
  return typeof value === 'string' && value !== '' ? value : undefined;
};

const definitionFor = (
  subagentType: string,
  { checkoutRoot }: DefinitionForOptions,
): AgentDefinition | null => {
  const path = join(checkoutRoot, '.claude', 'agents', `${subagentType}.md`);
  return existsSync(path) ? AgentDefinition.at(path) : null;
};

const describePair = ({ effort, model }: AgentTierRequest): string =>
  `model="${model}" and effort="${effort}"`;

const workerPairIn = (checkoutRoot: string): AgentTierRequest =>
  definitionFor(AgentId.Worker, { checkoutRoot })?.pin ?? DefaultAgentTierFallback;

const overTierRefusal = (
  subagentType: string,
  request: AgentTierRequest,
  { isPinned, remedy }: OverTierRefusalOptions,
): AgentTierRefusal => {
  const omission = isPinned ? ', or without model and effort,' : '';
  const overTier =
    `agent-tier: this ${subagentType} call runs on ${describePair(request)}, which its tier does ` +
    `not admit. Reissue the call with ${describePair(remedy)}${omission} and nothing else ` +
    `changed. ${RuleReference}`;
  return subagentType === AgentId.Worker
    ? {
        named: [
          request.model === remedy.model ? null : request.model,
          request.effort === remedy.effort ? null : `${request.effort} effort`,
        ].filter(term => term !== null),
        raise:
          `agent-tier: this ${AgentId.Worker} call asks for ${describePair(request)}, above what ` +
          'its tier admits. Approve it only if you asked for a higher tier.',
        reason:
          `${overTier} The call runs with no prompt where the developer's latest message names ` +
          'the model and, where it differs from the pin, the effort as "<effort> effort". Where ' +
          'the developer asked for a higher tier in other words, end the prompt with "# ' +
          'tier-raise-ok" and the developer is asked to approve the call.',
      }
    : { named: [], raise: null, reason: overTier };
};

const definitionRefusalFor = (
  definition: AgentDefinition,
  { checkoutRoot, subagentType, toolInput }: DefinitionRefusalOptions,
): AgentTierRefusal | null => {
  const { validation } = definition;
  if (!validation.valid) {
    return {
      named: [],
      raise: null,
      reason:
        `agent-tier: every ${subagentType} call is refused, because its agent definition at ` +
        `${relative(checkoutRoot, definition.path)} is invalid: ${validation.problems.join(' ')} ` +
        'The definition must be fixed before the agent can run; `yarn agents:check` lists ' +
        `every problem. ${RuleReference}`,
    };
  }
  const request = {
    effort: pinOf(toolInput, 'effort') ?? validation.pin.effort,
    model: pinOf(toolInput, 'model') ?? validation.pin.model,
  };
  return definition.admitsTier(request)
    ? null
    : overTierRefusal(subagentType, request, { isPinned: true, remedy: validation.pin });
};

/**
 * Explains why a call to a type with no agent definition is refused, or returns null where the call
 * may run.
 *
 * Claude Code runs a subagent on the session's model and effort wherever its call leaves one out,
 * and a type with no definition has no pin to stand in for either.
 */
const undefinedTypeRefusalFor = (
  subagentType: string,
  toolInput: unknown,
): AgentTierRefusal | null => {
  const model = pinOf(toolInput, 'model');
  const effort = pinOf(toolInput, 'effort');
  if (model === undefined || effort === undefined) {
    const missing = [model === undefined ? ['model'] : [], effort === undefined ? ['effort'] : []]
      .flat()
      .join(' and ');
    return {
      named: [],
      raise: null,
      reason:
        `agent-tier: this ${subagentType} call names no ${missing}, and ${subagentType} has no ` +
        'agent definition in this checkout to pin one, so the subagent would inherit the ' +
        `session's. Reissue the call with ${describePair(DefaultAgentTierFallback)} and nothing ` +
        `else changed. ${RuleReference}`,
    };
  }
  const request = { effort, model };
  return DefaultTierSet.admits(request)
    ? null
    : overTierRefusal(subagentType, request, {
        isPinned: false,
        remedy: DefaultAgentTierFallback,
      });
};

/**
 * Explains why a subagent call is refused, for its type, for an invalid agent definition or for a
 * pair its tiers do not admit, or returns null where the call may run.
 *
 * A hook cannot rewrite a call's arguments, so the reason names the type or the pair to pass and
 * the session reissues the call with it.
 *
 * @param {unknown} toolInput The Agent call's arguments.
 * @param {string} checkoutRoot The checkout whose agent definitions declare each type's tiers.
 *
 * @returns {AgentTierRefusal | null}
 *   The reason the call is refused, with the prompt that puts a raise to the developer where the
 *   refusal admits one and the words that developer's message must carry to name that raise, or
 *   null where the call may run.
 */
export const agentTierRefusalFor = (
  toolInput: unknown,
  checkoutRoot: string,
): AgentTierRefusal | null => {
  const subagentType = pinOf(toolInput, 'subagent_type') ?? GeneralPurposeSubagentType;
  if (isUngatedSubagentType(subagentType)) {
    return null;
  }
  if (isRefusedSubagentType(subagentType)) {
    return {
      named: [],
      raise: null,
      reason:
        `agent-tier: a ${subagentType} call is refused: it inherits the session's tier wherever ` +
        `a call omits one, carries every tool, and has no definition narrowing its task. Reissue ` +
        `the call with subagent_type="${AgentId.Worker}" and without model or effort: the ` +
        `${AgentId.Worker} agent runs on ${describePair(workerPairIn(checkoutRoot))}. Where ` +
        `${AgentId.Worker} is not among your agent types, the session started in a checkout ` +
        `without .claude/agents/${AgentId.Worker}.md: relaunch it in this checkout, or ask the ` +
        `developer to set AGENT_TIER_MODE=warn. ${RuleReference}`,
    };
  }
  const definition = definitionFor(subagentType, { checkoutRoot });
  return definition === null
    ? undefinedTypeRefusalFor(subagentType, toolInput)
    : definitionRefusalFor(definition, { checkoutRoot, subagentType, toolInput });
};

/**
 * Decides whether a refused subagent call is denied or put to the developer, or returns null where
 * the call may run.
 *
 * A raise the developer's own message named runs without a prompt, because the prompt exists to
 * stop a tier nobody asked for, and naming the tier is the ask.
 *
 * @param {unknown} toolInput The Agent call's arguments.
 * @param {string} checkoutRoot The checkout whose agent definitions declare each type's tiers.
 * @param {AgentTierDecisionOptions} [options] The check of a raise against what the developer
 *   typed.
 *
 * @returns {AgentTierDecision | null} The decision on the call, or null where it may run.
 */
export const agentTierDecisionFor = (
  toolInput: unknown,
  checkoutRoot: string,
  { hasDeveloperNamed = () => false }: AgentTierDecisionOptions = {},
): AgentTierDecision | null => {
  const refusal = agentTierRefusalFor(toolInput, checkoutRoot);
  if (refusal === null) {
    return null;
  }
  if (refusal.raise !== null && refusal.named.length > 0 && hasDeveloperNamed(refusal.named)) {
    return null;
  }
  const prompt = field(toolInput, 'prompt');
  return refusal.raise !== null && typeof prompt === 'string' && RaiseToken.test(prompt)
    ? { kind: 'ask', reason: refusal.raise }
    : { kind: 'deny', reason: refusal.reason };
};

/**
 * Denies a subagent call whose type is refused or whose model and effort its type does not admit,
 * and asks the developer to approve a `worker` raise its prompt marks, and lets through a raise the
 * developer's latest message named. In `warn` mode the hook advises in every refused case instead.
 *
 * The hook enforces each type's tiers rather than advising them, because a dispatching session left
 * to advice sends code and spec writers to Opus at high effort, at a cost of 215,000 to 252,000
 * tokens a batch.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const transcript = SessionTranscript.at(stringField(payload, 'transcript_path') ?? '');
  const isVerifying =
    context.mode === 'deny' &&
    settingOr(process.env.AGENT_TIER_RAISE_POLICY, 'verify') === 'verify' &&
    (stringField(payload, 'agent_id') ?? '') === '';
  const decision = agentTierDecisionFor(field(payload, 'tool_input'), context.checkoutRoot, {
    hasDeveloperNamed: terms =>
      isVerifying && terms.every(term => transcript.latestPromptNames(term)),
  });
  if (decision === null) {
    return null;
  }
  if (context.mode !== 'deny') {
    return advice(decision.reason);
  }
  return decision.kind === 'ask' ? approvalPrompt(decision.reason) : denial(decision.reason);
};

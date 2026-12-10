import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, field } from '@tooling/lib/claude-hooks';

/**
 * Defines the one subagent type the hook gates.
 *
 * A general-purpose or planning subagent may legitimately need the session's model, and the hook
 * cannot read intent off a prompt.
 */
const GatedSubagentType = 'Explore';

/**
 * Defines the model an Explore subagent runs on.
 *
 * Only this exact lowercase name passes, because the harness accepts no other spelling: a call
 * spelling it otherwise would fail or fall back rather than run on Haiku.
 */
const RequiredModel = 'haiku';

/**
 * Returns the reason an Agent call is refused, or null where the call is not an Explore launch or
 * already pins Haiku.
 *
 * The harness does not default to Haiku on its own: an `Agent` call that omits `model` takes the
 * agent definition's model, and with no Explore definition in this repository it inherits the
 * session's, which keeps the context saving and forfeits the rate saving.
 *
 * @param {unknown} toolInput The call's `tool_input`.
 *
 * @returns {string | null} The reason, naming the argument to add.
 */
export const reasonFor = (toolInput: unknown): null | string => {
  if (field(toolInput, 'subagent_type') !== GatedSubagentType) {
    return null;
  }
  const model = field(toolInput, 'model');
  if (model === RequiredModel) {
    return null;
  }
  const passed =
    model === undefined
      ? "omitted model, so the subagent inherits the session's"
      : `passed model=${JSON.stringify(model)}`;
  return (
    `prefer-haiku-explore: this Explore call ${passed}. An Explore subagent runs on Haiku ` +
    'whatever model the session runs on: retrieval gains nothing from a stronger model, and pays ' +
    'its rate on every file the subagent reads. Reissue the call with model="haiku" and nothing ' +
    'else changed. The rule is .claude/rules/discovery.md.'
  );
};

/**
 * Answers an Explore launch that does not pin Haiku by the registry mode, enforcing the model pin
 * in `.claude/rules/discovery.md` rather than advising it: `off` answers nothing, `deny` refuses
 * the call, and any other value lets it through with the reason attached.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const reason = reasonFor(field(payload, 'tool_input'));
  if (reason === null) {
    return null;
  }
  return context.mode === 'deny' ? denial(reason) : advice(reason);
};

import { marksPullRequestReady } from '@tooling/github/api';
import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, approvalPrompt, denial, stringField } from '@tooling/lib/claude-hooks';
import { SessionTranscript } from '@tooling/monorepo/model';

const ReadyWord = 'ready';

const Reason =
  'draft-ready-gate: this call marks a pull request ready for review, which asks for its review ' +
  "and can start its CI run. A pull request is marked ready only on the developer's word for it. " +
  'Their latest message naming "ready" lets the call through.';

/**
 * Leaves a call that marks a pull request ready for review to the developer, unless the developer's
 * latest typed message names "ready".
 *
 * Marking a pull request ready asks for its review, so it waits on the developer's word. A
 * subagent's call never passes on that message, because a message the developer typed to the
 * session cannot speak for a call a subagent decided to make.
 */
export const hook: Hook = (payload, context) => {
  if (context.mode === 'off' || !marksPullRequestReady(payload, { cwd: context.cwd })) {
    return null;
  }
  const isSubagentCall = (stringField(payload, 'agent_id') ?? '') !== '';
  if (
    !isSubagentCall &&
    SessionTranscript.at(stringField(payload, 'transcript_path') ?? '').latestPromptNames(ReadyWord)
  ) {
    return null;
  }
  if (context.mode === 'warn') {
    return advice(Reason);
  }
  return context.mode === 'deny' ? denial(Reason) : approvalPrompt(Reason);
};

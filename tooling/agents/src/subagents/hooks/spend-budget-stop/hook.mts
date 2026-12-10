import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, stringField } from '@tooling/lib/claude-hooks';
import { SessionTranscript } from '@tooling/monorepo/model';

const ReportToolName = 'SubagentHandback';

/**
 * Stops a subagent whose latest dispatch has read more tokens than its budget allows, by refusing
 * its next tool call with a message that tells it to end on its report.
 *
 * Claude Code offers no way to end a running subagent, so the text of a refused call is the one
 * channel that can make it stop and report. Wall time is not stopped on, because ending a fixer
 * that is still working at its time budget costs a second dispatch of the same work.
 */
export const hook: Hook = (payload, context) => {
  const agentId = stringField(payload, 'agent_id') ?? '';
  const agentType = stringField(payload, 'agent_type') ?? '';
  const transcriptPath = stringField(payload, 'transcript_path') ?? '';
  if (
    context.mode === 'off' ||
    agentId === '' ||
    agentType === '' ||
    transcriptPath === '' ||
    stringField(payload, 'tool_name') === ReportToolName
  ) {
    return null;
  }
  const overrun = SessionTranscript.ofAgent({ agentId, transcriptPath }).readTokenOverrun(
    agentType,
  );
  if (overrun === null) {
    return null;
  }
  const reason =
    `SPEND BUDGET STOP: this agent has read ${overrun.spend.readTokens} tokens, past its ` +
    `budget of ${overrun.budget.readTokens}. Make no further tool calls. End now with your ` +
    'report of what you did and what is left, and the dispatching session carries on from it. ' +
    'SPEND_BUDGET_STOP_MODE=warn lets the call through.';
  return context.mode === 'deny' ? denial(reason) : advice(reason);
};

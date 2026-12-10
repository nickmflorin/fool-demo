import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, field, stringField } from '@tooling/lib/claude-hooks';
import { ResumeContextCeiling } from '@tooling/monorepo/config/spend-budgets';
import { SessionTranscript } from '@tooling/monorepo/model';

/**
 * Refuses, or warns of, a message the main session sends to a subagent whose context has grown
 * past {@link ResumeContextCeiling}.
 *
 * Every request an agent makes reads its whole context again, so each request after a message to an
 * agent with a large context pays for all of it, where a fresh agent pays only for its brief.
 */
export const hook: Hook = (payload, context) => {
  const recipient = stringField(field(payload, 'tool_input'), 'to') ?? '';
  const transcriptPath = stringField(payload, 'transcript_path') ?? '';
  if (
    context.mode === 'off' ||
    (stringField(payload, 'agent_id') ?? '') !== '' ||
    recipient === '' ||
    transcriptPath === ''
  ) {
    return null;
  }
  const tokens =
    SessionTranscript.ofRecipient({ recipient, transcriptPath })?.latestContextTokens ?? null;
  if (tokens === null || tokens <= ResumeContextCeiling) {
    return null;
  }
  const reason =
    `RESUME CEILING: the agent ${recipient} holds ${tokens} tokens of context, past the ceiling ` +
    `of ${ResumeContextCeiling}. Every request it makes after this message reads all of that ` +
    "again. Dispatch a fresh agent with the files and that agent's report instead, per " +
    '.rule-library/workflow/subagent-dispatch.md. RESUME_CEILING_MODE=warn lets the message ' +
    'through.';
  return context.mode === 'deny' ? denial(reason) : advice(reason);
};

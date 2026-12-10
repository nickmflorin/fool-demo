import type { Hook } from '@tooling/lib/claude-hooks';
import { field, stringField } from '@tooling/lib/claude-hooks';
import { HookMode } from '@tooling/monorepo/config/hooks';
import { RuleId } from '@tooling/monorepo/config/rules';
import { AssistantReply, SessionTranscript } from '@tooling/monorepo/model';

const InefficiencyRemarksRule = `.rule-library/${RuleId.InefficiencyRemarks}.md`;

const reasonFor = (phrase: string): string =>
  [
    `hindsight-proposal: the reply remarks on the session's own inefficiency ("${phrase}"), and ` +
      'this turn neither called `AskUserQuestion` nor staged an `improve candidate add` with ' +
      '`--options`.',
    `${InefficiencyRemarksRule} makes such a remark a fix proposal. In the same reply:`,
    "- name a concrete fix in the repository's rules, hooks, skills, agent definitions or " +
      'tooling, by the file or the mechanism it changes;',
    '- say what the fix changes for the next session, and what declining it costs;',
    '- ask whether to make it with `AskUserQuestion`, offering the where-or-when answer set, or ' +
      'stage it with `improve candidate add` carrying `--options` that name the fix.',
    'Three cases need no question, and one line saying which applies answers this hold:',
    '- the fix is made in code this pull request adds or modifies, so name its commit;',
    '- the developer already approved the fix, so say that they did;',
    "- the matched wording is no remark on this session's cost, so say that it is not.",
  ].join('\n');

/**
 * Holds the turn on a reply that remarks on the session's own inefficiency where the session has
 * proposed no fix since the developer's latest typed message.
 *
 * In `warn` mode the reason reaches the developer alone, as a `systemMessage`, because Claude Code
 * passes a Stop hook's text to the model only when the hook holds the turn.
 */
export const hook: Hook = (payload, { mode }) => {
  if (mode === HookMode.Off || field(payload, 'stop_hook_active') === true) {
    return null;
  }
  const { hindsightPhrase } = AssistantReply.of(
    stringField(payload, 'last_assistant_message') ?? '',
  );
  const transcriptPath = stringField(payload, 'transcript_path');
  if (
    hindsightPhrase === null ||
    transcriptPath === undefined ||
    SessionTranscript.at(transcriptPath).hasProposedFixSinceLatestPrompt
  ) {
    return null;
  }
  const reason = reasonFor(hindsightPhrase);
  return mode === HookMode.Warn ? { systemMessage: reason } : { decision: 'block', reason };
};

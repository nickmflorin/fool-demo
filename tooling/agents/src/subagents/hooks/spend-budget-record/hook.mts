import { DateTime } from 'luxon';
import type { Hook } from '@tooling/lib/claude-hooks';
import { field, stringField } from '@tooling/lib/claude-hooks';
import { SessionTranscript } from '@tooling/monorepo/model';

import type { SentinelOptions } from '../../../sessions/index.mts';

import {
  WriteGateDenialReader,
  WriteHoldingDenialKinds,
} from '../../../rules/hooks/write-scope-reminder/denial-reader.mts';
import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { SpendLedger, SpendLedgerKind } from '../../spend-budget/ledger.mts';

interface SpendRecordOptions {
  readonly agentId: string;
  readonly agentType: string;
  readonly ledgerOptions: Pick<SentinelOptions, 'sessionId' | 'stateDir'>;
  readonly transcriptPath: string;
}

const recordSpend = ({
  agentId,
  agentType,
  ledgerOptions,
  transcriptPath,
}: SpendRecordOptions): void => {
  const transcript = SessionTranscript.ofAgent({ agentId, transcriptPath });
  const spend = transcript.latestDispatchSpend;
  const latestDispatch = transcript.dispatches.at(-1);
  const budget = transcript.latestDispatchBudget(agentType);
  if (
    latestDispatch !== undefined &&
    spend !== null &&
    (transcript.readTokenOverrun(agentType) !== null || spend.wallSeconds > budget.wallSeconds)
  ) {
    const { length } = transcript
      .denials(WriteGateDenialReader)
      .filter(denial => WriteHoldingDenialKinds.has(denial.kind));
    SpendLedger.at(ledgerOptions).append([
      {
        agentId,
        agentType,
        at: DateTime.utc().toISO(),
        budget,
        calls: latestDispatch.toolCalls,
        denials: length,
        kind: SpendLedgerKind.Agent,
        measurements: {
          advisor: latestDispatch.advisor,
          messagesAfterLaunch: transcript.messagesAfterLaunch,
          peakContextTokens: latestDispatch.peakContextTokens,
          requests: latestDispatch.requests,
        },
        spend,
        startingContextTokens: transcript.startingContextTokens,
      },
    ]);
  }
};

/**
 * Records a breach in the session's spend ledger when a stopping subagent has spent past its
 * budget.
 *
 * Claude Code delivers a SubagentStop hook's output to the stopping subagent and never to the
 * session that dispatched it, so a breach is written to the ledger rather than returned.
 */
export const hook: Hook = (payload, context) => {
  const agentId = stringField(payload, 'agent_id');
  const agentType = stringField(payload, 'agent_type');
  const transcriptPath = stringField(payload, 'transcript_path');
  if (
    context.mode === 'off' ||
    field(payload, 'stop_hook_active') === true ||
    agentId === undefined ||
    agentId === '' ||
    agentType === undefined ||
    agentType === '' ||
    transcriptPath === undefined ||
    transcriptPath === ''
  ) {
    return null;
  }
  recordSpend({
    agentId,
    agentType,
    ledgerOptions: sentinelOptionsOf(payload),
    transcriptPath,
  });
  return null;
};

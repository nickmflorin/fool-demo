import { DateTime } from 'luxon';
import { Checkout } from '@tooling/github/checkouts';
import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, denial, field, stringField } from '@tooling/lib/claude-hooks';
import {
  DispatchesSinceCommitLimit,
  isDispatchLimitExemptAgentType,
} from '@tooling/monorepo/config/spend-budgets';

import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { SpendLedger, SpendLedgerKind } from '../../spend-budget/ledger.mts';

const atLimitTextOf = (launched: number): string =>
  `DISPATCH LIMIT: ${launched} agents have been launched since the last commit, at the limit of ` +
  `${DispatchesSinceCommitLimit}. Commit the finished agents' work before launching another: ` +
  'sweep the doc debt, then commit each finished stream by path once no running agent holds its ' +
  'files. DISPATCH_LIMIT_MODE=warn lets the launch through.';

const LastBeforeLimitText =
  `DISPATCH LIMIT: this launch is the last before the limit of ${DispatchesSinceCommitLimit} ` +
  "agents since the last commit. Commit the finished agents' work before the next launch.";

export const hook: Hook = (payload, context) => {
  const agentType = stringField(field(payload, 'tool_input'), 'subagent_type');
  const toolUseId = stringField(payload, 'tool_use_id');
  if (
    context.mode === 'off' ||
    (stringField(payload, 'agent_id') ?? '') !== '' ||
    toolUseId === undefined ||
    toolUseId === '' ||
    isDispatchLimitExemptAgentType(agentType)
  ) {
    return null;
  }
  const ledger = SpendLedger.at(sentinelOptionsOf(payload));
  ledger.append([
    {
      agentType: agentType ?? 'unknown',
      at: DateTime.utc().toISO(),
      kind: SpendLedgerKind.Launch,
      toolUseId,
    },
  ]);
  const { headAuthoredAt } = Checkout.at(context.checkoutRoot);
  if (headAuthoredAt === null) {
    return null;
  }
  const position = ledger.launchPositionSince(headAuthoredAt, toolUseId);
  if (position === null || position < DispatchesSinceCommitLimit) {
    return null;
  }
  if (position === DispatchesSinceCommitLimit) {
    return advice(LastBeforeLimitText);
  }
  const text = atLimitTextOf(position - 1);
  return context.mode === 'deny' ? denial(text) : advice(text);
};

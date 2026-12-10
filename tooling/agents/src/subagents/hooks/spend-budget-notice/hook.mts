import type { Hook } from '@tooling/lib/claude-hooks';
import { stringField } from '@tooling/lib/claude-hooks';
import { ClaudeHookEvent } from '@tooling/monorepo/config/hooks';
import type { Check } from '@tooling/monorepo/model';
import { findingsOf } from '@tooling/monorepo/model';

import type { AgentBreach, AgentMeasurements } from '../../spend-budget/ledger.mts';

import { sentinelOptionsOf } from '../../../sessions/index.mts';
import { SpendLedger } from '../../spend-budget/ledger.mts';

const NameAndContinue =
  'Name it in one line in your next reply and keep working, because this notice blocks nothing ' +
  'and no answer is awaited. The line gives';

interface MeasuredBreach {
  readonly breach: AgentBreach;
  readonly measurements: AgentMeasurements;
}

interface SizedBreach extends MeasuredBreach {
  readonly startingContextTokens: number;
}

const countedOf = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : 's'}`;

const RequestsChecks: readonly Check<MeasuredBreach>[] = [
  {
    applies: () => true,
    message: ({ measurements }) =>
      `It made ${countedOf(measurements.requests, 'request')} and its context peaked at ` +
      `${measurements.peakContextTokens} tokens.`,
  },
];

const StartingContextChecks: readonly Check<SizedBreach>[] = [
  {
    applies: ({ breach, measurements }) =>
      measurements.messagesAfterLaunch <= 0 &&
      measurements.requests > 1 &&
      breach.spend.readTokens > 0,
    message: ({ breach, measurements, startingContextTokens }) =>
      `${Math.round(
        ((startingContextTokens * (measurements.requests - 1)) / breach.spend.readTokens) * 100,
      )}% of the tokens it read were its starting context read again.`,
  },
];

const AdvisorAndMessageChecks: readonly Check<MeasuredBreach>[] = [
  {
    applies: ({ measurements }) => measurements.advisor.calls > 0,
    message: ({ measurements }) =>
      `It called the advisor ${countedOf(measurements.advisor.calls, 'time')}. The advisor read ` +
      `${measurements.advisor.inputTokens} tokens, which the budget does not count, wrote ` +
      `${measurements.advisor.outputTokens} and took ${measurements.advisor.seconds} seconds.`,
  },
  {
    applies: ({ breach, measurements }) =>
      measurements.advisor.calls > 0 &&
      breach.spend.wallSeconds > breach.budget.wallSeconds &&
      breach.spend.wallSeconds - measurements.advisor.seconds <= breach.budget.wallSeconds,
    message: () => "Without the advisor's seconds the agent is inside its time budget.",
  },
  {
    applies: ({ measurements }) => measurements.messagesAfterLaunch > 0,
    message: ({ measurements }) =>
      `${countedOf(measurements.messagesAfterLaunch, 'message')} reached it after launch.`,
  },
];

const measurementSentencesOf = (measured: MeasuredBreach): readonly string[] => [
  ...findingsOf(RequestsChecks, measured),
  ...(measured.breach.startingContextTokens === null
    ? []
    : findingsOf(StartingContextChecks, {
        ...measured,
        startingContextTokens: measured.breach.startingContextTokens,
      })),
  ...findingsOf(AdvisorAndMessageChecks, measured),
];

const descriptionOf = (breach: AgentBreach): string =>
  [
    `SPEND BUDGET: the ${breach.agentType} agent ${breach.agentId} read ` +
      `${breach.spend.readTokens} tokens over ${breach.spend.wallSeconds} seconds against a ` +
      `budget of ${breach.budget.readTokens} tokens and ${breach.budget.wallSeconds} seconds ` +
      `(${breach.calls} calls, ${breach.startingContextTokens ?? 'unknown'} tokens at start, ` +
      `${breach.denials} write-gate denials).`,
    ...(breach.measurements === undefined
      ? []
      : measurementSentencesOf({ breach, measurements: breach.measurements })),
    `${NameAndContinue} what the agent did and these measurements.`,
  ].join(' ');

/**
 * Tells the dispatching session of the spend breaches the ledger holds that it has not yet been
 * told of, describing only the latest one for each agent and marking them all as noticed, and tells
 * it to name each described breach in one line and keep working.
 *
 * Claude Code delivers a SubagentStop hook's output only to the stopping subagent, so the session
 * learns of a breach through a hook of its own, on a prompt or after an Agent call.
 */
export const hook: Hook = (payload, context) => {
  const agentId = stringField(payload, 'agent_id');
  if (context.mode === 'off' || (agentId !== undefined && agentId !== '')) {
    return null;
  }
  const ledger = SpendLedger.at(sentinelOptionsOf(payload));
  const breaches = ledger.unnoticedBreaches();
  if (breaches.length === 0) {
    return null;
  }
  ledger.markNoticed(breaches);
  return {
    additionalContext: Array.from(
      new Map(breaches.map(({ breach }) => [breach.agentId, breach])).values(),
      breach => descriptionOf(breach),
    ).join('\n\n'),
    hookEventName:
      stringField(payload, 'hook_event_name') === ClaudeHookEvent.UserPromptSubmit
        ? ClaudeHookEvent.UserPromptSubmit
        : ClaudeHookEvent.PostToolUse,
  };
};

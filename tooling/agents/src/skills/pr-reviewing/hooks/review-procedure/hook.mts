import { existsSync } from 'node:fs';

import { DateTime } from 'luxon';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import { agentTypeOf, arrayField, field, settingOr, stringField } from '@tooling/lib/claude-hooks';
import type {
  PlainReviewProcedureEvent,
  RequiredReviewStep,
  ReviewReference,
} from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import {
  ReviewProcedureEvent,
  ReviewProcedureEventRoles,
  ReviewReferences,
  ReviewStopCommandName,
  ReviewStopNoticePostCommand,
} from '@tooling/monorepo/config/pull-requests/review-procedure-events';
import { SkillId } from '@tooling/monorepo/config/skills';
import type {
  CaptureStopVerdict,
  OpenCapture,
  ReviewerOutcome,
  ReviewProcedureLog,
  ReviewStopVerdict,
} from '@tooling/monorepo/model';
import {
  CaptureStopAction,
  ReviewerLaunch,
  ReviewerReportMessage,
  ReviewStopAction,
  SessionTranscript,
} from '@tooling/monorepo/model';

import { reviewProcedureLogOf } from '../../review-procedure-log.mts';
import { referenceReaderFor } from '../review-scope/tool-reads.mts';

const StepNames = Object.freeze({
  [ReviewProcedureEvent.Claimed]:
    'the review claim: `yarn workspace @tooling/agents pr-feedback comment --pull-request <n> ' +
    '--body /reviewing` on each open pull request in peer mode, or, where a condition skips it, ' +
    'the skip recorded with `yarn workspace @tooling/agents review-claim:skip --pull-request <n> ' +
    '--reason <reason>` (Step 1c, _Claim the review with `/reviewing`_). A hold on posting, such ' +
    'as "prepare only" or "do not post", never skips it: the claim is bookkeeping and posts no ' +
    'review. A missing claim never holds the review back either: post it now, however late, or ' +
    'record its skip, and run no review step again for it',
  [ReviewProcedureEvent.CodeReview]:
    "the defects part: the built-in `/code-review` over the round's range, or the source " +
    '`--code-review` names, returned or turned off in the composition, or its step refused ' +
    '(Step 3, _Run the built-in correctness review_)',
  [ReviewProcedureEvent.Composed]:
    'the compose step, which merges the parts into one composed review and records it',
  [ReviewProcedureEvent.CorpusCovered]:
    'the coverage check, `yarn rules:coverage`, over every reviewer of each pull request, run ' +
    'once its reviewers have reported (Step 3)',
  [ReviewProcedureEvent.Reviewer]:
    'a `pr-reviewer` agent for each pull request, or the test reviewer, a `pr-rule-reviewer`, ' +
    'where the main list is empty (Step 1b)',
} as const satisfies Record<RequiredReviewStep, string>);

const SubagentEvents: Partial<Record<string, PlainReviewProcedureEvent>> = {
  'pr-finding-refuter': ReviewProcedureEvent.Refuter,
  'pr-reviewer': ReviewProcedureEvent.Reviewer,
  'pr-rule-reviewer': ReviewProcedureEvent.RuleReviewer,
};

const ModeSkills: ReadonlySet<string> = new Set([SkillId.PrPeerReviewing, SkillId.PrSelfReviewing]);

const SkillEvents: Partial<Record<string, PlainReviewProcedureEvent>> = {
  'code-review': ReviewProcedureEvent.CodeReview,
  [SkillId.PrPeerReviewing]: ReviewProcedureEvent.Started,
  [SkillId.PrReviewing]: ReviewProcedureEvent.Started,
  [SkillId.PrSelfReviewing]: ReviewProcedureEvent.Started,
};

const ownEntryOf = <T,>(table: Partial<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined;

const LeadingSlash = /^\//;

const TrailingArguments = /\s.*$/s;

const NamespacePrefix = /^.*:/;

const baseNameOf = (reference: string): string =>
  reference
    .trim()
    .replace(LeadingSlash, '')
    .replace(TrailingArguments, '')
    .replace(NamespacePrefix, '')
    .toLowerCase();

const invokedSkillOf = (payload: unknown): string => {
  if (stringField(payload, 'hook_event_name') === 'UserPromptExpansion') {
    return baseNameOf(stringField(payload, 'command_name') ?? '');
  }
  return baseNameOf(stringField(field(payload, 'tool_input'), 'skill') ?? '');
};

const toolEventOf = (payload: unknown): null | PlainReviewProcedureEvent => {
  const toolName = stringField(payload, 'tool_name') ?? '';
  const input = field(payload, 'tool_input');
  if (toolName === 'Skill') {
    return ownEntryOf(SkillEvents, invokedSkillOf(payload)) ?? null;
  }
  if (toolName === 'Agent' || toolName === 'Task') {
    return ownEntryOf(SubagentEvents, stringField(input, 'subagent_type') ?? '') ?? null;
  }
  return (referenceReaderFor(toolName)?.(input) ?? null) === null
    ? null
    : ReviewProcedureEvent.DiffRead;
};

const RefuterEvents = Object.freeze({
  [ReviewProcedureEvent.Captured]: false,
  [ReviewProcedureEvent.CaptureOpen]: false,
  [ReviewProcedureEvent.CeilingReached]: false,
  [ReviewProcedureEvent.CheckoutElsewhere]: false,
  [ReviewProcedureEvent.Claimed]: false,
  [ReviewProcedureEvent.ClaimSkipped]: false,
  [ReviewProcedureEvent.Closed]: false,
  [ReviewProcedureEvent.CodeReview]: false,
  [ReviewProcedureEvent.Composed]: false,
  [ReviewProcedureEvent.CorpusCovered]: false,
  [ReviewProcedureEvent.DefectsCarried]: false,
  [ReviewProcedureEvent.DiffRead]: false,
  [ReviewProcedureEvent.Discarded]: false,
  [ReviewProcedureEvent.EarlierRound]: false,
  [ReviewProcedureEvent.Held]: false,
  [ReviewProcedureEvent.LeadCarried]: false,
  [ReviewProcedureEvent.MainListEmpty]: false,
  [ReviewProcedureEvent.NoReaderDue]: false,
  [ReviewProcedureEvent.PendingReview]: false,
  [ReviewProcedureEvent.ReadersDue]: false,
  [ReviewProcedureEvent.Refuter]: true,
  [ReviewProcedureEvent.Resumed]: false,
  [ReviewProcedureEvent.Reviewer]: false,
  [ReviewProcedureEvent.ReviewerFailed]: false,
  [ReviewProcedureEvent.ReviewerReported]: false,
  [ReviewProcedureEvent.ReviewStopped]: false,
  [ReviewProcedureEvent.RuleReviewer]: false,
  [ReviewProcedureEvent.Started]: false,
  [ReviewProcedureEvent.StepRefused]: false,
  [ReviewProcedureEvent.StopNoticed]: false,
} as const satisfies Record<ReviewProcedureEvent, boolean>);

const StartedEvents = Object.freeze({
  [ReviewProcedureEvent.Captured]: false,
  [ReviewProcedureEvent.CaptureOpen]: false,
  [ReviewProcedureEvent.CeilingReached]: false,
  [ReviewProcedureEvent.CheckoutElsewhere]: false,
  [ReviewProcedureEvent.Claimed]: false,
  [ReviewProcedureEvent.ClaimSkipped]: false,
  [ReviewProcedureEvent.Closed]: false,
  [ReviewProcedureEvent.CodeReview]: false,
  [ReviewProcedureEvent.Composed]: false,
  [ReviewProcedureEvent.CorpusCovered]: false,
  [ReviewProcedureEvent.DefectsCarried]: false,
  [ReviewProcedureEvent.DiffRead]: false,
  [ReviewProcedureEvent.Discarded]: false,
  [ReviewProcedureEvent.EarlierRound]: false,
  [ReviewProcedureEvent.Held]: false,
  [ReviewProcedureEvent.LeadCarried]: false,
  [ReviewProcedureEvent.MainListEmpty]: false,
  [ReviewProcedureEvent.NoReaderDue]: false,
  [ReviewProcedureEvent.PendingReview]: false,
  [ReviewProcedureEvent.ReadersDue]: false,
  [ReviewProcedureEvent.Refuter]: false,
  [ReviewProcedureEvent.Resumed]: false,
  [ReviewProcedureEvent.Reviewer]: false,
  [ReviewProcedureEvent.ReviewerFailed]: false,
  [ReviewProcedureEvent.ReviewerReported]: false,
  [ReviewProcedureEvent.ReviewStopped]: false,
  [ReviewProcedureEvent.RuleReviewer]: false,
  [ReviewProcedureEvent.Started]: true,
  [ReviewProcedureEvent.StepRefused]: false,
  [ReviewProcedureEvent.StopNoticed]: false,
} as const satisfies Record<ReviewProcedureEvent, boolean>);

const isRefuterEvent = (event: ReviewProcedureEvent): boolean => RefuterEvents[event];

const isStartedEvent = (event: ReviewProcedureEvent): boolean => StartedEvents[event];

const refuterLaunchOf = (payload: unknown): null | PlainReviewProcedureEvent => {
  const event =
    stringField(payload, 'hook_event_name') === 'PreToolUse' ? toolEventOf(payload) : null;
  return event !== null && isRefuterEvent(event) ? event : null;
};

const ReportMessageReaders: Partial<Record<string, (payload: unknown) => string | undefined>> = {
  PreToolUse: payload =>
    stringField(payload, 'tool_name') === 'SubagentHandback'
      ? stringField(field(payload, 'tool_input'), 'message')
      : undefined,
  SubagentStop: payload => stringField(payload, 'last_assistant_message'),
};

const reportMessageOf = (payload: unknown): string =>
  ownEntryOf(ReportMessageReaders, stringField(payload, 'hook_event_name') ?? '')?.(payload) ?? '';

const reviewerOutcomeRecorderOf = (
  payload: unknown,
  reviewLog: ReviewProcedureLog,
): ((outcome: ReviewerOutcome) => void) | null => {
  if (agentTypeOf(payload) !== 'pr-reviewer') {
    return null;
  }
  const { isError, isReport } = ReviewerReportMessage.of(reportMessageOf(payload));
  if (isReport) {
    return outcome => reviewLog.recordReviewerReport(outcome);
  }
  return isError && stringField(payload, 'hook_event_name') === 'SubagentStop'
    ? outcome => reviewLog.recordReviewerFailure(outcome)
    : null;
};

const reviewerPullRequestOf = (payload: unknown, agentId: string): null | number => {
  const transcriptPath =
    stringField(payload, 'transcript_path') ?? stringField(payload, 'agent_transcript_path');
  if (transcriptPath === undefined) {
    return null;
  }
  const { openingPrompt } = SessionTranscript.ofAgent({ agentId, transcriptPath });
  const { pullRequest } = ReviewerLaunch.of(openingPrompt ?? '');
  return pullRequest;
};

const expansionEventOf = (payload: unknown): null | PlainReviewProcedureEvent => {
  const skillEvent = ownEntryOf(SkillEvents, invokedSkillOf(payload));
  return skillEvent !== undefined && isStartedEvent(skillEvent) ? skillEvent : null;
};

const EventReaders: Partial<
  Record<string, (payload: unknown) => null | PlainReviewProcedureEvent>
> = {
  PreToolUse: toolEventOf,
  UserPromptExpansion: expansionEventOf,
};

interface IsRecordedForOptions {
  readonly event: PlainReviewProcedureEvent;
  readonly payload: unknown;
  readonly reviewLog: ReviewProcedureLog;
}

const isRecordedFor = ({ event, payload, reviewLog }: IsRecordedForOptions): boolean => {
  if (event !== ReviewProcedureEvent.Started) {
    return ReviewProcedureEventRoles[event].opensReview || reviewLog.isReviewInProgress();
  }
  return !ModeSkills.has(invokedSkillOf(payload)) || !reviewLog.hasReachedReviewSteps();
};

type EventRecorder = (reviewLog: ReviewProcedureLog, payload: unknown) => void;

const launchPullRequestOf = (payload: unknown): null | number =>
  ReviewerLaunch.of(stringField(field(payload, 'tool_input'), 'prompt') ?? '').pullRequest;

const EventRecorders = Object.freeze({
  [ReviewProcedureEvent.Reviewer]: (reviewLog, payload) =>
    reviewLog.recordReviewerLaunch({
      pullRequest: launchPullRequestOf(payload),
      startedAt: DateTime.now().toUTC().toISO(),
    }),
  [ReviewProcedureEvent.RuleReviewer]: (reviewLog, payload) =>
    reviewLog.recordRuleReviewerLaunch({
      pullRequest: launchPullRequestOf(payload),
      startedAt: DateTime.now().toUTC().toISO(),
    }),
  [ReviewProcedureEvent.Started]: reviewLog =>
    reviewLog.recordStart({ startedAt: DateTime.now().toUTC().toISO() }),
} as const satisfies Record<
  | typeof ReviewProcedureEvent.Reviewer
  | typeof ReviewProcedureEvent.RuleReviewer
  | typeof ReviewProcedureEvent.Started,
  EventRecorder
>);

type RecorderEvent = keyof typeof EventRecorders;

const hasRecorder = (event: PlainReviewProcedureEvent): event is RecorderEvent =>
  Object.hasOwn(EventRecorders, event);

const recordEventOf = ({ event, payload, reviewLog }: IsRecordedForOptions): void => {
  if (!hasRecorder(event)) {
    reviewLog.record(event);
    return;
  }
  EventRecorders[event](reviewLog, payload);
};

const ReviewerAgentTypes: ReadonlySet<string> = new Set(
  Object.entries(SubagentEvents).flatMap(([agentType, event]) =>
    event !== undefined && hasRecorder(event) ? [agentType] : [],
  ),
);

const isReviewerInBackground = (payload: unknown): boolean =>
  arrayField(payload, 'background_tasks').some(task =>
    ReviewerAgentTypes.has(stringField(task, 'agent_type') ?? ''),
  );

const holdReasonFor = (missing: readonly RequiredReviewStep[]): string =>
  [
    'review-procedure: this turn ran a `pr-reviewing` review that reached the review steps, and ' +
      'it is ending before these steps ran:',
    ...missing.map(step => `- ${StepNames[step]}`),
    'Every review runs them, whichever checks it runs: a check that is off writes no corpus, a ' +
      'part no reader filled is composed as turned off, and nothing else is dropped. Run each ' +
      'one before reporting. Where the developer stopped the review, say so in the report and ' +
      'end the turn: a review that records no further step after a hold closes at its next Stop.',
  ].join('\n');

const stopNoticeHoldReasonFor = (pullRequests: readonly number[]): string =>
  [
    'review-procedure: this turn stopped the `pr-reviewing` review of these pull requests with a ' +
      'reader still owed, and the notice saying so is not posted on them yet:',
    ...pullRequests.map(
      pullRequest =>
        `- #${pullRequest}: \`${ReviewStopNoticePostCommand} --pull-request ` +
        `${pullRequest} --body-file <the notice path ${ReviewStopCommandName} printed>\``,
    ),
    `Post each notice with the call \`${ReviewStopCommandName}\` printed, and run no other ` +
      'review step for a stopped pull request: nothing is composed or posted for it. Where the ' +
      'developer stopped the review, say so in the report and end the turn: a review that ' +
      'records no further step after a hold closes at its next Stop.',
  ].join('\n');

const captureHoldReasonFor = ({ pullRequest, skill }: OpenCapture): string => {
  const command = `pr-reviewing ${pullRequest ?? '<pr>'} --code-review=captured`;
  const source = skill === null ? 'a review skill' : `\`${skill}\``;
  return (
    `review-procedure: this turn ran ${source} on a pull request, and its capture was never ` +
    `composed into a review. Compose it with \`${command}\`. Where the developer does not want ` +
    'it, say so in the report and end the turn: the capture is discarded at the next Stop, ' +
    'with nothing posted.'
  );
};

const referenceHoldReasonFor = (unread: readonly ReviewReference[]): string =>
  [
    'review-procedure: this turn ran a `pr-reviewing` review in which these conditions held, and ' +
      'it is ending without having read the reference each one opens:',
    ...unread.map(reference =>
      [
        `- \`${ReviewReferences[reference].path}\`, read when`,
        ReviewReferences[reference].condition,
      ].join(' '),
    ),
    'Read each one now and run what it sets that this review has not run yet, then report. Where ' +
      'the developer stopped the review, say so in the report and end the turn: a review that ' +
      'records no further step after a hold closes at its next Stop.',
  ].join('\n');

const reviewReasonsOf = (verdict: ReviewStopVerdict): readonly string[] => {
  switch (verdict.action) {
    case ReviewStopAction.Close:
    case ReviewStopAction.None:
      return [];
    case ReviewStopAction.Hold:
      return [
        ...(verdict.stopNoticeOwedFor.length === 0
          ? []
          : [stopNoticeHoldReasonFor(verdict.stopNoticeOwedFor)]),
        ...(verdict.missing.length === 0 ? [] : [holdReasonFor(verdict.missing)]),
        ...(verdict.unread.length === 0 ? [] : [referenceHoldReasonFor(verdict.unread)]),
      ];
  }
};

const captureReasonsOf = (verdict: CaptureStopVerdict): readonly string[] => {
  switch (verdict.action) {
    case CaptureStopAction.Discard:
    case CaptureStopAction.None:
      return [];
    case CaptureStopAction.Hold:
      return [captureHoldReasonFor(verdict.capture)];
  }
};

const stopOutcomeOf = (payload: unknown, reviewLog: ReviewProcedureLog): HookOutcome => {
  if (field(payload, 'stop_hook_active') === true || isReviewerInBackground(payload)) {
    return null;
  }
  const transcriptPath = stringField(payload, 'transcript_path');
  const verdict = reviewLog.stopVerdict(
    transcriptPath === undefined || !existsSync(transcriptPath)
      ? null
      : SessionTranscript.at(transcriptPath),
  );
  reviewLog.recordStop(verdict);
  const reasons = [...reviewReasonsOf(verdict.review), ...captureReasonsOf(verdict.capture)];
  return reasons.length === 0 ? null : { decision: 'block', reason: reasons.join('\n\n') };
};

export const hook: Hook = (payload, { mode }) => {
  if (settingOr(mode, 'hold') === 'off') {
    return null;
  }
  const sessionId = stringField(payload, 'session_id');
  if (sessionId === undefined) {
    return null;
  }
  const reviewLog = reviewProcedureLogOf(sessionId);
  const hookEvent = stringField(payload, 'hook_event_name') ?? '';
  const agentId = stringField(payload, 'agent_id');
  const isMainAgent = agentId === undefined;
  if (isMainAgent && hookEvent === 'Stop') {
    return stopOutcomeOf(payload, reviewLog);
  }
  const recordOutcome = isMainAgent ? null : reviewerOutcomeRecorderOf(payload, reviewLog);
  if (agentId !== undefined && recordOutcome !== null) {
    if (reviewLog.isReviewInProgress()) {
      recordOutcome({ agentId, pullRequest: reviewerPullRequestOf(payload, agentId) });
    }
    return null;
  }
  const event =
    (isMainAgent ? ownEntryOf(EventReaders, hookEvent)?.(payload) : refuterLaunchOf(payload)) ??
    null;
  if (event !== null && isRecordedFor({ event, payload, reviewLog })) {
    recordEventOf({ event, payload, reviewLog });
  }
  return null;
};

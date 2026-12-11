/**
 * Defines the kinds of record a hook appends to the activity log.
 */
export const ActivityRecordType = Object.freeze({
  Agent: 'agent',
  Check: 'check',
  Code: 'code',
  Decision: 'decision',
  Hook: 'hook',
  Parked: 'parked',
  Session: 'session',
  Tool: 'tool',
} as const);

export type ActivityRecordType = (typeof ActivityRecordType)[keyof typeof ActivityRecordType];

/**
 * Defines the moments of a tool call, an agent or a session an activity record is written at.
 */
export const ActivityPhase = Object.freeze({
  End: 'end',
  Failed: 'failed',
  Post: 'post',
  Pre: 'pre',
  Start: 'start',
  Stop: 'stop',
} as const);

export type ActivityPhase = (typeof ActivityPhase)[keyof typeof ActivityPhase];

/**
 * Defines what a hook's answer did to the call or the turn it ran on.
 */
export const HookOutcomeDecision = Object.freeze({
  Advise: 'advise',
  Deny: 'deny',
  Hold: 'hold',
  Pass: 'pass',
} as const);

export type HookOutcomeDecision = (typeof HookOutcomeDecision)[keyof typeof HookOutcomeDecision];

/**
 * Defines the decisions of a hook a run event reports.
 */
export const GuardDecision = Object.freeze({
  Advise: HookOutcomeDecision.Advise,
  Deny: HookOutcomeDecision.Deny,
  Hold: HookOutcomeDecision.Hold,
} as const);

export type GuardDecision = (typeof GuardDecision)[keyof typeof GuardDecision];

/**
 * Defines the states a recorded check passes through.
 */
export const RecordedCheckState = Object.freeze({
  Failed: 'failed',
  Passed: 'passed',
  Started: 'started',
} as const);

export type RecordedCheckState = (typeof RecordedCheckState)[keyof typeof RecordedCheckState];

/**
 * Defines the kinds of event a recorded run's log holds.
 */
export const RunEventKind = Object.freeze({
  AgentActivity: 'agent.activity',
  AgentFinished: 'agent.finished',
  AgentLaunched: 'agent.launched',
  AgentMoved: 'agent.moved',
  AgentProgress: 'agent.progress',
  AgentSaid: 'agent.said',
  CheckRun: 'check.run',
  CodeWritten: 'code.written',
  Decision: 'decision',
  FixApplied: 'fix.applied',
  GateHeld: 'gate.held',
  GateReleased: 'gate.released',
  Guard: 'guard',
  IssueState: 'issue.state',
  FindingFixed: 'finding.fixed',
  FindingRaised: 'finding.raised',
  Ledger: 'ledger',
  Metrics: 'metrics',
  PullRequestStage: 'pr.stage',
  PullRequestState: 'pr.state',
  RuleRead: 'rule.read',
  RunFinished: 'run.finished',
  RunStarted: 'run.started',
  SessionState: 'session.state',
  Unattended: 'unattended',
} as const);

export type RunEventKind = (typeof RunEventKind)[keyof typeof RunEventKind];

/**
 * Defines where the recorder read an event from.
 */
export const RunEventSource = Object.freeze({
  Board: 'board',
  GitHub: 'github',
  Hook: 'hook',
  FindingFixed: 'finding.fixed',
  FindingRaised: 'finding.raised',
  Ledger: 'ledger',
  Sessions: 'sessions',
} as const);

export type RunEventSource = (typeof RunEventSource)[keyof typeof RunEventSource];

/**
 * Defines the statuses of a pull request's stage the recorder reports.
 */
export const RunStageStatus = Object.freeze({
  Active: 'active',
  Done: 'done',
} as const);

export type RunStageStatus = (typeof RunStageStatus)[keyof typeof RunStageStatus];

/**
 * Defines the states of a pull request's checks a run event reports.
 */
export const PullRequestChecksState = Object.freeze({
  Failing: 'failing',
  None: 'none',
  Passing: 'passing',
  Pending: 'pending',
} as const);

export type PullRequestChecksState =
  (typeof PullRequestChecksState)[keyof typeof PullRequestChecksState];

/**
 * Defines the standings of a pull request's review a run event reports.
 */
export const PullRequestReviewState = Object.freeze({
  Approved: 'approved',
  ChangesRequested: 'changes-requested',
  Commented: 'commented',
  None: 'none',
} as const);

export type PullRequestReviewState =
  (typeof PullRequestReviewState)[keyof typeof PullRequestReviewState];

/**
 * Defines the reasons a write to a run's recording fails.
 */
export const RunRecordingFailureReason = Object.freeze({
  Unwritable: 'the file could not be written',
} as const);

export type RunRecordingFailureReason =
  (typeof RunRecordingFailureReason)[keyof typeof RunRecordingFailureReason];

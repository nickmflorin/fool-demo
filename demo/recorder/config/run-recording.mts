/**
 * Defines the repository path of the directory that holds a run's recording, which sits in the
 * store's data directory.
 *
 * The hook runner reads this module before a checkout's install is known to resolve, so it imports
 * nothing.
 */
export const RunRecordingDirectory = '.store/.data.local/mission-control';

/**
 * Defines the file the hooks append their activity records to while a run is recorded.
 */
export const ActivityLogFileName = 'activity.jsonl';

/**
 * Defines the repository path of the file whose presence says a run is being recorded.
 */
export const RecordingMarkerPath = `${RunRecordingDirectory}/recording.json`;

/**
 * Defines the directory under the recording directory that holds each run's event log.
 */
export const RunLogsDirectoryName = 'runs';

/**
 * Defines the label a recorded run's first event carries.
 */
export const RecordedRunLabel = 'TIME-LAPSE OF A RECORDED RUN';

/**
 * Defines the name a run is recorded under where the command names none.
 */
export const DefaultRunScenario = 'unattended';

/**
 * Defines the product name a run's first event carries where the command names none.
 */
export const DefaultRunProduct = 'Larder';

/**
 * Defines the agent type the session that conducts a run is recorded as.
 */
export const LeadAgentType = 'lead';

/**
 * Defines the stations of the flow an agent is recorded at.
 */
export const RunStation = Object.freeze({
  Ci: 'ci',
  Draft: 'draft',
  Fix: 'fix',
  Implement: 'implement',
  Issues: 'issues',
  Merged: 'merged',
  Rebase: 'rebase',
  Review: 'review',
} as const);

export type RunStation = (typeof RunStation)[keyof typeof RunStation];

/**
 * Defines the stages of a pull request the dashboard draws.
 */
export const RunStage = Object.freeze({
  Address: 'address',
  Ci: 'ci',
  Land: 'land',
  Open: 'open',
  Rebase: 'rebase',
  Review: 'review',
} as const);

export type RunStage = (typeof RunStage)[keyof typeof RunStage];

/**
 * Defines the names a recorded check carries.
 */
export const RunCheckName = Object.freeze({
  Ci: 'ci',
  Format: 'format',
  Lint: 'lint',
  Rules: 'rules',
  Spelling: 'spelling',
  Tests: 'tests',
  Types: 'types',
} as const);

export type RunCheckName = (typeof RunCheckName)[keyof typeof RunCheckName];

/**
 * Defines the most characters of what an agent said that one event carries.
 */
export const SaidTextLimit = 120;

/**
 * Defines the most characters of a tool call's target that one activity record carries.
 */
export const ActivityTargetLimit = 300;

/**
 * Defines the most characters of an agent's brief that one activity record carries.
 */
export const ActivityBriefLimit = 2000;

/**
 * Defines the most characters of a hook's reason that one event carries as its summary.
 */
export const GuardSummaryLimit = 200;

/**
 * Defines how often, in milliseconds, the recorder reads each of its sources.
 */
export const RecorderIntervalsMs = Object.freeze({
  activity: 250,
  board: 1000,
  github: 15_000,
  metrics: 2000,
  sessions: 5000,
} as const);

/**
 * Defines what a commit made at each station fixes, or null where a commit there is no fix.
 */
export const StationCommitFixes = Object.freeze({
  [RunStation.Ci]: 'committed a CI fix',
  [RunStation.Draft]: null,
  [RunStation.Fix]: null,
  [RunStation.Implement]: null,
  [RunStation.Issues]: null,
  [RunStation.Merged]: null,
  [RunStation.Rebase]: null,
  [RunStation.Review]: null,
} as const satisfies Record<RunStation, null | string>);

/**
 * Defines the station an agent of each type starts at.
 */
export const AgentTypeStations: Readonly<Partial<Record<string, RunStation>>> = Object.freeze({
  'code-fixer': RunStation.Fix,
  'conflict-resolver': RunStation.Rebase,
  'design-writer': RunStation.Implement,
  'feedback-triager': RunStation.Review,
  'issue-implementer': RunStation.Implement,
  [LeadAgentType]: RunStation.Issues,
  'local-verifier': RunStation.Ci,
  'planned-code-writer': RunStation.Implement,
  'pr-finding-refuter': RunStation.Review,
  'pr-lens-reviewer': RunStation.Review,
  'pr-reviewer': RunStation.Review,
  'pr-rule-reviewer': RunStation.Review,
  'pr-writer': RunStation.Fix,
  'prose-writer': RunStation.Implement,
  'test-failure-triage': RunStation.Ci,
  'test-writer': RunStation.Implement,
});

/**
 * Defines the station a `pr-writer` starts at where its brief names the unit, first match first.
 */
export const WriterBriefStations: readonly {
  readonly pattern: RegExp;
  readonly station: RunStation;
}[] = Object.freeze([
  { pattern: /\b(?:rebase|restack|conflicts?)\b/i, station: RunStation.Rebase },
  { pattern: /\b(?:fix-ci|CI|failing (?:check|job)s?)\b/, station: RunStation.Ci },
]);

/**
 * Defines the progress states an agent that changes files passes through.
 */
export const WritingAgentProgress = Object.freeze([
  'queued',
  'reading',
  'writing',
  'pushing',
  'done',
] as const);

/**
 * Defines the progress states an agent that only reads passes through.
 */
export const ReadingAgentProgress = Object.freeze(['queued', 'reading', 'done'] as const);

/**
 * Defines the agent types recorded with the progress states of an agent that changes files.
 */
export const WritingAgentTypes: ReadonlySet<string> = new Set([
  'code-fixer',
  'code-mover',
  'conflict-resolver',
  'design-writer',
  'issue-implementer',
  LeadAgentType,
  'local-verifier',
  'planned-code-writer',
  'pr-writer',
  'prose-writer',
  'test-writer',
  'worker',
]);

/**
 * Defines the tools whose successful call changes a file.
 */
export const FileWritingTools: ReadonlySet<string> = new Set(['Edit', 'MultiEdit', 'Write']);

/**
 * Defines the repository directories whose files are rules or requirements cards.
 */
export const RuleReadDirectories = Object.freeze(['.rule-library', '.rule-cards', '.claude/rules']);

/**
 * Defines the shell commands recorded as a check, first match first.
 */
export const CheckCommandPatterns: readonly {
  readonly check: RunCheckName;
  readonly pattern: RegExp;
}[] = Object.freeze([
  { check: RunCheckName.Types, pattern: /\byarn\b[^|;&]*\btypecheck\b|\btsc\b/ },
  { check: RunCheckName.Lint, pattern: /\byarn\b[^|;&]*\beslint\b|\byarn\b[^|;&]*\blint\b/ },
  { check: RunCheckName.Format, pattern: /\bprettier(?:-write)?\b/ },
  { check: RunCheckName.Spelling, pattern: /\bcspell\b|\bdictionary:check\b/ },
  {
    check: RunCheckName.Rules,
    pattern: /\byarn\b[^|;&]*\b(?:validators|[\w:-]+:check|constraints)\b/,
  },
  { check: RunCheckName.Tests, pattern: /\byarn\b[^|;&]*\btest(?::[\w-]+)?\b|\bvitest\b/ },
]);

/**
 * Defines the shell commands recorded as something the run did with no person present.
 */
export const UnattendedCommandPatterns: readonly {
  readonly pattern: RegExp;
  readonly what: string;
}[] = Object.freeze([
  { pattern: /\bgit\b[^|;&]*\bpush\b/, what: 'pushed a branch' },
  { pattern: /\bsubmit-review\b/, what: 'posted a review' },
  { pattern: /\bpr-feedback\b/, what: 'replied to review feedback' },
  {
    pattern: /\bgh\b[^|;&]*\bpr\b[^|;&]*\bcreate\b|pulls\b[^|;&]*-f title=/,
    what: 'opened a pull request',
  },
]);

/**
 * Defines the tools whose call opens a pull request.
 */
export const PullRequestOpeningTools: ReadonlySet<string> = new Set([
  'mcp__github__create_pull_request',
]);

/**
 * Defines the tools whose call merges a pull request.
 */
export const PullRequestMergingTools: ReadonlySet<string> = new Set([
  'mcp__github__merge_pull_request',
]);

/**
 * Defines the cap on running agents a run's first event carries where the command names none.
 */
export const DefaultRunAgentCap = 6;

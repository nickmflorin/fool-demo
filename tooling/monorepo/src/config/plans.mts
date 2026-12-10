/**
 * Defines the kinds of engineering-journal document a scaffold creates.
 */
export const PlanScaffoldKind = Object.freeze({
  Adr: 'adr',
  Plan: 'plan',
  Spec: 'spec',
  Spike: 'spike',
} as const);

export type PlanScaffoldKind = (typeof PlanScaffoldKind)[keyof typeof PlanScaffoldKind];

export const PlanScaffoldKinds = {
  [PlanScaffoldKind.Adr]: { template: '.claude/skills/docs-writing-adr/templates/adr.md' },
  [PlanScaffoldKind.Plan]: { template: '.claude/skills/docs-writing-plan/templates/plan' },
  [PlanScaffoldKind.Spec]: { template: '.claude/skills/docs-writing-spec/templates/spec.md' },
  [PlanScaffoldKind.Spike]: { template: '.claude/skills/docs-writing-spike/templates/spike.md' },
} as const satisfies Record<PlanScaffoldKind, { readonly template: string }>;

export const PlanPartTemplatesDirectory = '.claude/skills/docs-writing-plan/templates/parts';

export const PlanPart = Object.freeze({
  Amendments: 'amendments',
  Architecture: 'architecture',
  Components: 'components',
  Decisions: 'decisions',
  OpenItems: 'open-items',
  Roadmap: 'roadmap',
} as const);

export type PlanPart = (typeof PlanPart)[keyof typeof PlanPart];

export const PlanParts = {
  [PlanPart.Amendments]: { file: 'amendments.md' },
  [PlanPart.Architecture]: { file: 'architecture.md' },
  [PlanPart.Components]: { file: 'components.md' },
  [PlanPart.Decisions]: { file: 'decisions.md' },
  [PlanPart.OpenItems]: { file: 'open-items.md' },
  [PlanPart.Roadmap]: { file: 'roadmap.md' },
} as const satisfies Record<PlanPart, { readonly file: `${PlanPart}.md` }>;

/**
 * Defines the text a scaffolded document carries in place of an issue reference when no issue
 * was given.
 */
export const PlanScaffoldNotFiledIssue = 'not filed';

/**
 * Defines the page names, without an ordering prefix, that mark a plan page as a register of
 * decisions, findings or questions rather than a page of work.
 */
export const PlanRegisterPageName = Object.freeze({
  Amendments: PlanPart.Amendments,
  Audit: 'audit',
  Audits: 'audits',
  Decision: 'decision',
  Decisions: PlanPart.Decisions,
  Finding: 'finding',
  Findings: 'findings',
  OpenDecisions: 'open-decisions',
  OpenItem: 'open-item',
  OpenItems: PlanPart.OpenItems,
  OpenQuestions: 'open-questions',
  Question: 'question',
  Questions: 'questions',
} as const);

/**
 * Defines a page name that marks a plan page as a register rather than a page of work.
 */
export type PlanRegisterPageName = (typeof PlanRegisterPageName)[keyof typeof PlanRegisterPageName];

/**
 * Defines the directories of a plan whose pages are records rather than pages of work.
 */
export const PlanRecordDirectory = Object.freeze({
  Architecture: 'architecture',
  Findings: 'findings',
  Research: 'research',
} as const);

/**
 * Defines a directory name that marks the plan pages beneath it as records.
 */
export type PlanRecordDirectory = (typeof PlanRecordDirectory)[keyof typeof PlanRecordDirectory];

/**
 * Defines the most entries one judging or refuting batch holds, every batch drawn from a single
 * page.
 */
export const PlanJudgeBatchSize = 6;

/**
 * Defines the statuses a phase table states for a phase, which the phase page's items also
 * derive.
 */
export const PlanPhaseStatus = Object.freeze({
  Done: 'Done',
  InProgress: 'In progress',
  NotStarted: 'Not started',
} as const);

export type PlanPhaseStatus = (typeof PlanPhaseStatus)[keyof typeof PlanPhaseStatus];

/**
 * Defines the states a plan item's checkbox is in.
 */
export const PlanItemState = Object.freeze({
  Ticked: 'ticked',
  Unticked: 'unticked',
} as const);

export type PlanItemState = (typeof PlanItemState)[keyof typeof PlanItemState];

/**
 * Defines the verdicts a judging agent may give a plan item or a Today statement.
 */
export const PlanVerdictKind = Object.freeze({
  Done: 'done',
  Holds: 'holds',
  NonCode: 'non-code',
  Open: 'open',
  Partial: 'partial',
  Stale: 'stale',
  Superseded: 'superseded',
} as const);

export type PlanVerdictKind = (typeof PlanVerdictKind)[keyof typeof PlanVerdictKind];

/**
 * Defines the item state each verdict judges, so a verdict given an item in the other state is a
 * mismatch.
 */
export const PlanVerdictKinds = {
  [PlanVerdictKind.Done]: { judges: PlanItemState.Unticked },
  [PlanVerdictKind.Holds]: { judges: PlanItemState.Ticked },
  [PlanVerdictKind.NonCode]: { judges: PlanItemState.Unticked },
  [PlanVerdictKind.Open]: { judges: PlanItemState.Unticked },
  [PlanVerdictKind.Partial]: { judges: PlanItemState.Unticked },
  [PlanVerdictKind.Stale]: { judges: PlanItemState.Ticked },
  [PlanVerdictKind.Superseded]: { judges: PlanItemState.Unticked },
} as const satisfies Record<PlanVerdictKind, { readonly judges: PlanItemState }>;

/**
 * Defines the verdicts a page's Today statement may be given.
 */
export const PlanStatementVerdictKinds = [
  PlanVerdictKind.Holds,
  PlanVerdictKind.Stale,
] as const satisfies readonly PlanVerdictKind[];

/**
 * Defines a verdict a page's Today statement may be given.
 */
export type PlanStatementVerdictKind = (typeof PlanStatementVerdictKinds)[number];

/**
 * Defines how many of the newest commits touching a path are read to attribute it to pull
 * requests.
 */
export const PlanAttributionCommitLimit = 5;

/**
 * Defines the most characters GitHub's search accepts in one query.
 */
export const IssueSearchQueryLengthLimit = 256;

/**
 * Defines the most boolean operators GitHub's search accepts in one query.
 */
export const IssueSearchQueryOperatorLimit = 5;

/**
 * Defines the most queries a search of a plan's terms runs.
 *
 * Each query runs as two searches, and GitHub allows 30 search requests a minute.
 */
export const PlanIssueSearchQueryLimit = 5;

/**
 * Defines how many days back an issue's closing may fall for a search of a plan's terms to find it.
 */
export const PlanIssueSearchClosedWindowDays = 90;

/**
 * Defines the most unlinked issues and pull requests a plan's relations keep as candidates.
 */
export const PlanCandidatePoolLimit = 30;

/**
 * Defines the fewest characters a word of a title needs to count toward matching a pull request's
 * title against a plan's phase titles.
 */
export const PlanTitleWordMinLength = 4;

/**
 * Defines the fewest phase title words a pull request's title must share for the pull request to
 * be a candidate on its title alone.
 */
export const PlanSharedTitleWordMinimum = 2;

/**
 * Defines the words a match of titles ignores, since they recur in titles of every subject and
 * carry no signal.
 */
export const PlanGenericTitleWords: ReadonlySet<string> = new Set([
  'adds',
  'each',
  'from',
  'into',
  'make',
  'phase',
  'phases',
  'plan',
  'plans',
  'that',
  'this',
  'what',
  'when',
  'with',
]);

/**
 * Defines the file names a search of a plan's terms leaves out, since they recur across the
 * repository and carry no signal.
 */
export const PlanGenericBasenames: ReadonlySet<string> = new Set([
  'CLAUDE.md',
  'README.md',
  'SKILL.md',
  'config.mts',
  'constants.mts',
  'constants.ts',
  'errors.mts',
  'exec.mts',
  'helpers.mts',
  'hook.mts',
  'index.js',
  'index.md',
  'index.mts',
  'index.ts',
  'index.tsx',
  'main.mts',
  'package.json',
  'schemas.mts',
  'tsconfig.json',
  'types.mts',
  'types.ts',
  'utils.mts',
]);

/**
 * Defines how many of an item's existing named paths a judging brief lists recent commits for.
 */
export const PlanBriefAttributedPathLimit = 4;

/**
 * Defines the most characters of an item's text a report line shows before cutting it short.
 */
export const PlanReportItemTextLimit = 160;

/**
 * Defines how many pages the report's Next Work section lists before counting the rest.
 */
export const PlanReportNextWorkLimit = 10;

/**
 * Defines which ticked items a run sends to be judged again.
 */
export const PlanTickedScope = Object.freeze({
  All: 'all',
  None: 'none',
  Suspect: 'suspect',
} as const);

export type PlanTickedScope = (typeof PlanTickedScope)[keyof typeof PlanTickedScope];

/**
 * Defines what checking a path an item names against the base's tracked paths found.
 */
export const PlanPathState = Object.freeze({
  Exists: 'exists',
  Missing: 'missing',
  Unchecked: 'unchecked',
} as const);

export type PlanPathState = (typeof PlanPathState)[keyof typeof PlanPathState];

/**
 * Defines the label a judging brief shows for each path state.
 */
export const PlanPathStates = {
  [PlanPathState.Exists]: { label: 'exists' },
  [PlanPathState.Missing]: { label: 'missing at base' },
  [PlanPathState.Unchecked]: { label: 'a pattern or a bare name, not checked' },
} as const satisfies Record<PlanPathState, { readonly label: string }>;

/**
 * Defines the kinds of GitHub item a plan's facts gather.
 */
export const PlanIssueKind = Object.freeze({
  Issue: 'issue',
  PullRequest: 'pull-request',
} as const);

export type PlanIssueKind = (typeof PlanIssueKind)[keyof typeof PlanIssueKind];

/**
 * Defines the states a gathered issue or pull request is in.
 */
export const PlanIssueState = Object.freeze({
  Closed: 'closed',
  Merged: 'merged',
  Open: 'open',
} as const);

export type PlanIssueState = (typeof PlanIssueState)[keyof typeof PlanIssueState];

/**
 * Defines the label the report shows for each issue state, and the rank the report sorts issues
 * by.
 */
export const PlanIssueStates = {
  [PlanIssueState.Closed]: { label: 'closed', rank: 1 },
  [PlanIssueState.Merged]: { label: 'merged', rank: 1 },
  [PlanIssueState.Open]: { label: 'open', rank: 0 },
} as const satisfies Record<PlanIssueState, { readonly label: string; readonly rank: number }>;

/**
 * Defines why an issue was gathered into a plan's facts.
 */
export const PlanIssueReason = Object.freeze({
  MentionsPlan: 'mentions-plan',
  Milestone: 'milestone',
  Named: 'named',
  SubIssue: 'sub-issue',
} as const);

export type PlanIssueReason = (typeof PlanIssueReason)[keyof typeof PlanIssueReason];

/**
 * Defines the label the report shows for each reason an issue was gathered.
 */
export const PlanIssueReasons = {
  [PlanIssueReason.MentionsPlan]: { label: 'its body names the plan' },
  [PlanIssueReason.Milestone]: { label: 'in the plan milestone' },
  [PlanIssueReason.Named]: { label: 'a plan page names it' },
  [PlanIssueReason.SubIssue]: { label: 'a sub-issue of a gathered issue' },
} as const satisfies Record<PlanIssueReason, { readonly label: string }>;

/**
 * Defines why an open pull request relates to a plan.
 */
export const PlanRelationReason = Object.freeze({
  ChangesNamedFile: 'changes-named-file',
  ChangesPlanPage: 'changes-plan-page',
  ClosesIssue: 'closes-issue',
  NamesIssue: 'names-issue',
  NamesPlan: 'names-plan',
} as const);

export type PlanRelationReason = (typeof PlanRelationReason)[keyof typeof PlanRelationReason];

/**
 * Defines the label the report shows for each reason a pull request relates to the plan.
 */
export const PlanRelationReasons = {
  [PlanRelationReason.ChangesNamedFile]: { label: 'changes a file an open item names' },
  [PlanRelationReason.ChangesPlanPage]: { label: 'changes a plan page' },
  [PlanRelationReason.ClosesIssue]: { label: 'closes an issue the plan names' },
  [PlanRelationReason.NamesIssue]: { label: 'names an issue the plan names' },
  [PlanRelationReason.NamesPlan]: { label: 'names the plan path' },
} as const satisfies Record<PlanRelationReason, { readonly label: string }>;

/**
 * Defines how a page with open items is left without an open issue.
 */
export const PlanIssueCoverage = Object.freeze({
  ClosedOnly: 'closed-only',
  None: 'none',
} as const);

export type PlanIssueCoverage = (typeof PlanIssueCoverage)[keyof typeof PlanIssueCoverage];

/**
 * Defines the label the report shows for each way a page is left without an open issue.
 */
export const PlanIssueCoverages = {
  [PlanIssueCoverage.ClosedOnly]: { label: 'only closed issues' },
  [PlanIssueCoverage.None]: { label: 'no issue at all' },
} as const satisfies Record<PlanIssueCoverage, { readonly label: string }>;

/**
 * Defines how the state of a page's own issue disagrees with the page's items.
 */
export const PlanIssueDriftKind = Object.freeze({
  ClosedWithOpenItems: 'closed-with-open-items',
  OpenWhenDone: 'open-when-done',
} as const);

export type PlanIssueDriftKind = (typeof PlanIssueDriftKind)[keyof typeof PlanIssueDriftKind];

/**
 * Defines the label the report shows for each way a page's own issue drifts from its items.
 */
export const PlanIssueDriftKinds = {
  [PlanIssueDriftKind.ClosedWithOpenItems]: { label: 'issue closed while items are open' },
  [PlanIssueDriftKind.OpenWhenDone]: { label: 'issue open while every item is done' },
} as const satisfies Record<PlanIssueDriftKind, { readonly label: string }>;

/**
 * Defines the steps of a run that hand batches to agents.
 */
export const PlanRunStep = Object.freeze({
  Judge: 'judge',
  Refute: 'refute',
} as const);

export type PlanRunStep = (typeof PlanRunStep)[keyof typeof PlanRunStep];

/**
 * Defines, for each step, the suffix of a batch's brief file and of the output file its agent
 * writes.
 */
export const PlanRunSteps = {
  [PlanRunStep.Judge]: { briefSuffix: '.md', outputSuffix: '.verdicts.json' },
  [PlanRunStep.Refute]: { briefSuffix: '.md', outputSuffix: '.reviews.json' },
} as const satisfies Record<
  PlanRunStep,
  { readonly briefSuffix: string; readonly outputSuffix: string }
>;

/**
 * Defines how many digits a batch's index is zero-padded to in its file names.
 */
export const PlanRunFileIndexWidth = 2;

/**
 * Defines the defects an audit of a plan edit reports on an item.
 */
export const PlanEditFindingKind = Object.freeze({
  Missing: 'missing',
  UnattributedTick: 'unattributed-tick',
  Unticked: 'unticked',
} as const);

export type PlanEditFindingKind = (typeof PlanEditFindingKind)[keyof typeof PlanEditFindingKind];

/**
 * Defines the description a finding's line gives for each kind of edit finding.
 */
export const PlanEditFindingKinds = {
  [PlanEditFindingKind.Missing]: { description: 'item removed or reworded' },
  [PlanEditFindingKind.UnattributedTick]: {
    description: 'item ticked with no dated landing note naming a pull request',
  },
  [PlanEditFindingKind.Unticked]: { description: 'item unticked' },
} as const satisfies Record<PlanEditFindingKind, { readonly description: string }>;

/**
 * Defines why a partial verdict is reported rather than split.
 */
export const PlanPartialHold = Object.freeze({
  MissingText: 'missing-text',
  Unlanded: 'unlanded',
  Unreviewed: 'unreviewed',
} as const);

export type PlanPartialHold = (typeof PlanPartialHold)[keyof typeof PlanPartialHold];

/**
 * Defines the description the report gives for each reason a partial is held.
 */
export const PlanPartialHolds = {
  [PlanPartialHold.MissingText]: { description: 'the verdict names no landed or remaining part' },
  [PlanPartialHold.Unlanded]: { description: 'no commit on the base names its pull requests' },
  [PlanPartialHold.Unreviewed]: { description: 'unreviewed' },
} as const satisfies Record<PlanPartialHold, { readonly description: string }>;

export const PlanSequencingConflictKind = Object.freeze({
  DiagramIssue: 'diagram-issue',
  DiagramMissingPhase: 'diagram-missing-phase',
  DiagramUnknownPhase: 'diagram-unknown-phase',
  RoadmapIssue: 'roadmap-issue',
  RoadmapMissingIssue: 'roadmap-missing-issue',
  RoadmapUnknownPhase: 'roadmap-unknown-phase',
} as const);

export type PlanSequencingConflictKind =
  (typeof PlanSequencingConflictKind)[keyof typeof PlanSequencingConflictKind];

/**
 * Defines the issue templates an issue a plan analysis proposes may be written to.
 */
export const PlanIssueTemplate = Object.freeze({
  Bug: 'bug',
  Deferred: 'deferred',
  Task: 'task',
} as const);

export type PlanIssueTemplate = (typeof PlanIssueTemplate)[keyof typeof PlanIssueTemplate];

/**
 * Defines how a plan analysis treats an open issue whose work landed only in part.
 *
 * An issue that an open pull request is set to close, or whose remainder one covers, is flagged
 * with that pull request and never split.
 */
export const PlanReorganizationKind = Object.freeze({
  Flagged: 'flagged',
  Split: 'split',
} as const);

export type PlanReorganizationKind =
  (typeof PlanReorganizationKind)[keyof typeof PlanReorganizationKind];

/**
 * Defines the references to an issue in a plan that a split repoints to one of its new issues.
 */
export const PlanReferenceKind = Object.freeze({
  LandsAs: 'lands-as',
  PhaseTable: 'phase-table',
  Roadmap: 'roadmap',
  SequencingDiagram: 'sequencing-diagram',
} as const);

export type PlanReferenceKind = (typeof PlanReferenceKind)[keyof typeof PlanReferenceKind];

/**
 * Defines the label an analysis brief and the report name each kind of plan reference by.
 */
export const PlanReferenceKinds = {
  [PlanReferenceKind.LandsAs]: {
    label: 'the sentence a page names the issue its work lands as in',
  },
  [PlanReferenceKind.PhaseTable]: { label: 'the phase table row' },
  [PlanReferenceKind.Roadmap]: { label: 'the roadmap row' },
  [PlanReferenceKind.SequencingDiagram]: { label: 'the sequencing diagram node' },
} as const satisfies Record<PlanReferenceKind, { readonly label: string }>;

/**
 * Defines the name of the analyst's brief file in a run directory.
 */
export const PlanAnalysisBriefFile = 'analysis.md';

/**
 * Defines the name of the file in a run directory that the analyst writes its verdict to.
 */
export const PlanAnalysisOutputFile = 'analysis.json';

/**
 * Defines the most characters of a candidate's body an analysis brief shows before cutting it
 * short.
 */
export const PlanAnalysisCandidateBodyLimit = 600;

export const PlanSequencingConflictKinds = {
  [PlanSequencingConflictKind.DiagramIssue]: {
    description: 'the sequencing diagram gives the phase another issue than the phase table',
  },
  [PlanSequencingConflictKind.DiagramMissingPhase]: {
    description: 'the phase table lists a phase the sequencing diagram does not show',
  },
  [PlanSequencingConflictKind.DiagramUnknownPhase]: {
    description: 'the sequencing diagram shows a phase the phase table does not list',
  },
  [PlanSequencingConflictKind.RoadmapIssue]: {
    description: 'the roadmap gives the phase another issue than the phase table',
  },
  [PlanSequencingConflictKind.RoadmapMissingIssue]: {
    description: 'the phase table gives the phase an issue the roadmap does not list',
  },
  [PlanSequencingConflictKind.RoadmapUnknownPhase]: {
    description: 'the roadmap names a phase page the phase table does not list',
  },
} as const satisfies Record<PlanSequencingConflictKind, { readonly description: string }>;

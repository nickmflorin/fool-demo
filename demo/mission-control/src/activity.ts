import type {
  CheckName,
  CiFailure,
  CodeStage,
  FindingTool,
  ReviewComment,
  RunEvent,
  Severity,
} from './events.ts';
import type { Guardrails } from './guardrails.ts';
import type { BoardState } from './state.ts';

import { CodeStages } from './events.ts';
import { initialGuardrails } from './guardrails.ts';
import { lookup } from './lookup.ts';
import { baseName, plural } from './words.ts';

export type CiStepState = 'failed' | 'passed' | 'pending' | 'skipped' | 'started';
export type CiJobState = 'cancelled' | 'failed' | 'passed' | 'queued' | 'started';
export type CiRunState = 'cancelled' | 'failed' | 'passed' | 'started';

export interface CiStepRow {
  changedDisplay: number;
  durationMs: null | number;
  failures: CiFailure[];
  index: number;
  name: string;
  output: string[];
  startedLog: null | number;
  state: CiStepState;
}

export interface CiJobRow {
  changedDisplay: number;
  durationMs: null | number;
  id: string;
  name: string;
  needs: string[];
  startedLog: null | number;
  state: CiJobState;
  steps: CiStepRow[];
}

export interface CiRunRow {
  attempt: number;
  changedDisplay: number;
  endedDisplay: null | number;
  endedLog: null | number;
  jobs: CiJobRow[];
  pullRequest: number;
  runId: string;
  sha: string;
  startedDisplay: number;
  startedLog: number;
  state: CiRunState;
  workspaces: string[];
}

export type ThreadOutcome = 'declined' | 'fixed' | 'open';

export interface ReviewThread extends ReviewComment {
  answeredDisplay: null | number;
  by: string;
  outcome: null | ThreadOutcome;
  reply: string;
  sha: null | string;
}

export interface ReviewCard {
  changedDisplay: number;
  id: string;
  postedDisplay: number;
  postedLog: number;
  pullRequest: number;
  reviewer: string;
  reviewerKind: 'agent' | 'teammate';
  summary: null | string;
  threads: ReviewThread[];
  verdict: 'APPROVE' | 'COMMENT' | 'REQUEST_CHANGES';
}

export type ToastTone = 'bad' | 'good' | 'warn';

/**
 * A short notice raised over whatever tab is showing.
 */
export interface Toast {
  display: number;
  pullRequest: null | number;
  text: string;
  title: string;
  tone: ToastTone;
}

/**
 * Seconds a toast stays up.
 */
export const ToastSeconds = 3.2;

export type LogKind = 'agent' | 'ci' | 'code' | 'guard' | 'pr' | 'review' | 'rules' | 'run';

export interface LogLine {
  agentId: null | string;
  display: number;
  kind: LogKind;
  log: number;
  pullRequest: null | number;
  text: string;
  tone: 'bad' | 'good' | 'info' | 'warn';
}

/**
 * Defines work passing from one worker to another: a session dispatching an agent, or one agent's
 * pull request going to the next.
 */
export interface Handoff {
  display: number;
  fromAgent: null | string;
  pullRequest: null | number;
  text: string;
  toAgent: string;
}

export type TabActivity = 'agents' | 'ci' | 'code' | 'log' | 'prs' | 'reviews';

/**
 * One problem a check raised on a write, and who fixed it at which stage.
 */
export interface FindingRow {
  agentId: null | string;
  by?: 'judge';
  defect: null | string;
  file: string;
  /**
   * How it was settled, or null while it is open. One the session dismissed is settled and not
   * fixed.
   */
  fixed: null | {
    by: 'agent' | 'autofix' | 'dismissed' | 'formatter';
    display: number;
    stage: CodeStage;
  };
  id: string;
  /**
   * Planted by the trouble injector, not made by the agent.
   */
  injected: boolean;
  line: number;
  message: string;
  /**
   * The pull request whose failed CI run found it, where no agent's own checks did.
   */
  pullRequest: null | number;
  raisedDisplay: number;
  rule: string;
  severity: 'error' | 'warning';
  stage: CodeStage;
  tool: FindingTool;
}

/**
 * A file an agent wrote: when, whether the gate held it first, and the findings raised on it.
 */
export interface WriteRow {
  count: number;
  file: string;
  heldDisplay: null | number;
  lines: number;
  tool: 'Edit' | 'Write';
  writtenDisplay: null | number;
}

/**
 * Describes one call an agent made, in plain words.
 */
export interface CallRow {
  display: number;
  /**
   * The name of the file it read or wrote, or null where it is about none.
   */
  file: null | string;
  id: string;
  /**
   * The rule files a reviewer was handed and has read, by path, or null for any other call.
   */
  ruleFiles: null | Readonly<Record<string, CallState>>;
  state: CallState;
  text: string;
}

type CallState = 'done' | 'failed' | 'running';

/**
 * Everything under the hood of one agent, for the inspector and the code pipeline.
 */
export interface Dossier {
  /**
   * The last calls it made, oldest first, without its reads of the rules. A developer's own session
   * keeps its calls under the developer.
   */
  calls: CallRow[];
  /**
   * What each stage's checks last said: the instant, and which of them still fail.
   */
  checked: Partial<Record<CodeStage, { display: number; failing: CheckName[] }>>;
  currentSkill: string;
  /**
   * The reasoning effort its launch named, or null where the log does not say.
   */
  effort: null | string;
  filesRead: string[];
  filesWritten: string[];
  findings: string[];
  holds: number;
  /**
   * The furthest stage its writes have reached, and when each stage was first reached.
   */
  reached: Partial<Record<CodeStage, number>>;
  rules: string[];
  skill: string;
  writes: WriteRow[];
}

/**
 * Returns what is known of an agent before it has done anything.
 */
export const emptyDossier = (): Dossier => ({
  calls: [],
  checked: {},
  currentSkill: '',
  effort: null,
  filesRead: [],
  filesWritten: [],
  findings: [],
  holds: 0,
  reached: {},
  rules: [],
  skill: '',
  writes: [],
});

/**
 * The skill an agent type is launched by, where the log does not say.
 */
export const SkillOfType: Record<string, string> = {
  'code-fixer': 'pr-addressing',
  'conflict-resolver': 'pr-rebasing',
  'design-writer': 'docs-writing-plan',
  'planned-code-writer': 'issue-planning',
  'pr-finding-refuter': 'pr-reviewing',
  'pr-lens-reviewer': 'pr-reviewing',
  'pr-reviewer': 'pr-reviewing',
  'pr-rule-reviewer': 'pr-reviewing',
  'pr-writer': 'pr-addressing',
  'prose-writer': 'ai-sweeping-doc-debt',
  'test-writer': 'pr-fixing-ci',
};

/**
 * The skill whose step a station is, for an agent the log moves without naming one.
 */
export const SkillOfStation: Record<string, string> = {
  ci: 'pr-watching-ci',
  draft: 'pr-self-reviewing',
  fix: 'pr-addressing',
  implement: 'issue-planning',
  issues: 'issue-planning',
  merged: 'pr-merging',
  rebase: 'pr-rebasing',
  review: 'pr-reviewing',
};

export interface Activity {
  ciRuns: CiRunRow[];
  dossiers: Record<string, Dossier>;
  /**
   * The pull request whose CI failed last. The log gives what CI found right after the failure, and
   * names no pull request on it.
   */
  failedCi: null | number;
  findings: Record<string, FindingRow>;
  guardrails: Guardrails;
  handoffs: Handoff[];
  logLines: LogLine[];
  reviewCards: ReviewCard[];
  /**
   * When each tab last had something new, and whether it was bad news.
   */
  tabs: Partial<Record<TabActivity, { bad: boolean; display: number }>>;
  toasts: Toast[];
}

export const initialActivity = (): Activity => ({
  ciRuns: [],
  dossiers: {},
  failedCi: null,
  findings: {},
  guardrails: initialGuardrails(),
  handoffs: [],
  logLines: [],
  reviewCards: [],
  tabs: {},
  toasts: [],
});

/**
 * Returns what failed in CI by the words of its stage, for a run whose jobs the log does not tell.
 */
const failedOn = ({ pullRequests }: BoardState, pullRequest: number): string => {
  const told = /^CI failed: (.+)$/.exec(lookup(pullRequests, pullRequest)?.text ?? '')?.at(1);
  return told?.split(' (').at(0) ?? 'a step failed';
};

/**
 * Tells whether a finding was put right, rather than being open or dismissed.
 */
export const isFixed = ({ fixed }: Pick<FindingRow, 'fixed'>): boolean => {
  switch (fixed?.by) {
    case 'agent':
    case 'autofix':
    case 'formatter':
      return true;
    case 'dismissed':
    case undefined:
      return false;
  }
};

/**
 * Defines how many of an agent's last calls are kept.
 */
const MostCalls = 12;

/**
 * Defines how each tool is told. A command is told by its own description.
 */
const CallWords = {
  Bash: { isFile: false, words: '' },
  Edit: { isFile: true, words: 'writes ' },
  Grep: { isFile: false, words: 'searches for ' },
  Read: { isFile: true, words: 'reads ' },
  Write: { isFile: true, words: 'writes ' },
} as const;

/**
 * Defines a file of rules a review cuts its corpus into for its readers, such as `rules-12.md` or
 * `focus-2.md`.
 */
const RuleFile = /(?:^|\/)(?:focus|rules)-\d+\.md$/;

const callOf = (
  { detail, id, state = 'done', tool }: Extract<RunEvent, { kind: 'chat.tool' }>,
  display: number,
): CallRow | null => {
  const told = lookup<string, { isFile: boolean; words: string }>(CallWords, tool);
  // The rules an agent reads are counted on their own.
  if (told === undefined || /\.rule-(?:cards|library)\b/.test(detail)) {
    return null;
  }
  const file = told.isFile ? baseName(detail) : null;
  switch (state) {
    case 'done':
    case 'failed':
    case 'running':
      return tool === 'Read' && RuleFile.test(detail)
        ? ruleReads({ [detail]: state }, display)
        : { display, file, id, ruleFiles: null, state, text: `${told.words}${file ?? detail}` };
    case 'held':
      // It is told by the guardrail that held it.
      return null;
  }
};

/**
 * Returns the one row that tells every rule file a reviewer reads, since their names say nothing to
 * a viewer and would push its other calls out.
 */
const ruleReads = (ruleFiles: Readonly<Record<string, CallState>>, display: number): CallRow => ({
  display,
  file: null,
  id: 'rule-files',
  ruleFiles,
  state: Object.values(ruleFiles).includes('running') ? 'running' : 'done',
  text: `reads ${plural(Object.keys(ruleFiles).length, 'rule file')}`,
});

const withCall = (calls: readonly CallRow[], row: CallRow): CallRow[] => {
  if (row.ruleFiles !== null) {
    const before = calls.find(({ ruleFiles }) => ruleFiles !== null);
    return [
      ...calls.filter(call => call !== before),
      ruleReads({ ...before?.ruleFiles, ...row.ruleFiles }, row.display),
    ].slice(-MostCalls);
  }
  return calls.some(({ id }) => id === row.id)
    ? calls.map(call => (call.id === row.id ? { ...row, display: call.display } : call))
    : [...calls, row].slice(-MostCalls);
};

const dossier = (
  activity: Activity,
  agentId: string,
  change: (entry: Dossier) => Dossier,
): Activity => ({
  ...activity,
  dossiers: {
    ...activity.dossiers,
    [agentId]: change(activity.dossiers[agentId] ?? emptyDossier()),
  },
});

const reach = (entry: Dossier, stage: CodeStage, display: number): Dossier =>
  entry.reached[stage] === undefined
    ? { ...entry, reached: { ...entry.reached, [stage]: display } }
    : entry;

/**
 * Returns the dossier with what a check just said of a stage: a check that failed counts against
 * the stage until it passes.
 */
const checked = (
  entry: Dossier,
  stage: CodeStage,
  { check, state }: Extract<RunEvent, { kind: 'check.run' }>,
  display: number,
): Dossier => {
  const others = (entry.checked[stage]?.failing ?? []).filter(name => name !== check);
  switch (state) {
    case 'failed':
      return {
        ...entry,
        checked: { ...entry.checked, [stage]: { display, failing: [...others, check] } },
      };
    case 'passed':
      return { ...entry, checked: { ...entry.checked, [stage]: { display, failing: others } } };
    case 'started':
      return entry;
  }
};

const addOnce = (list: string[], value: string, limit = 60): string[] =>
  list.includes(value) ? list : [...list, value].slice(-limit);

/**
 * The furthest stage an agent's writes have reached.
 */
export const frontierOf = (entry: Dossier | undefined): CodeStage | null => {
  if (entry === undefined) {
    return null;
  }
  let best: CodeStage | null = null;
  for (const stage of CodeStages) {
    if (entry.reached[stage] !== undefined) {
      best = stage;
    }
  }
  return best;
};

/**
 * Plain words for a finding's check.
 */
export const ToolName: Record<FindingTool, string> = {
  cspell: 'CSpell',
  eslint: 'ESLint',
  jsdoc: 'the JSDoc check',
  prettier: 'Prettier',
  rules: 'the rule check',
  tests: 'the tests',
  typescript: 'TypeScript',
  validators: 'the documentation check',
};

export const StageName: Record<CodeStage, string> = {
  'after-write': 'after write',
  ci: 'CI',
  commit: 'commit hook',
  push: 'push',
  stop: 'stop',
  'write-gate': 'write gate',
};

const LogLimit = 1500;

const touch = (activity: Activity, tab: TabActivity, display: number, bad = false): Activity => {
  const previous = activity.tabs[tab];
  const keepBad = previous !== undefined && previous.bad && display - previous.display < 1;
  return { ...activity, tabs: { ...activity.tabs, [tab]: { bad: bad || keepBad, display } } };
};

const toast = (activity: Activity, value: Toast): Activity => ({
  ...activity,
  toasts: [
    ...activity.toasts.filter(entry => value.display - entry.display < ToastSeconds * 3),
    value,
  ],
});

const line = (activity: Activity, value: LogLine): Activity => {
  const logLines =
    activity.logLines.length >= LogLimit
      ? activity.logLines.slice(-LogLimit + 1)
      : activity.logLines.slice();
  logLines.push(value);
  return { ...activity, logLines };
};

const updateRun = (
  activity: Activity,
  runId: string,
  change: (run: CiRunRow) => CiRunRow,
): Activity => {
  const found = activity.ciRuns.find(run => run.runId === runId);
  if (found === undefined) {
    return activity;
  }
  return {
    ...activity,
    ciRuns: activity.ciRuns.map(run => (run === found ? change(run) : run)),
  };
};

const updateJob = (run: CiRunRow, id: string, change: (job: CiJobRow) => CiJobRow): CiRunRow => ({
  ...run,
  jobs: run.jobs.map(job => (job.id === id ? change(job) : job)),
});

/**
 * One failure as the line a person reads in a CI log.
 */
export const failureLine = (failure: CiFailure): string => {
  switch (failure.kind) {
    case 'error':
    case 'forced':
      return failure.message;
    case 'format':
      return `[warn] ${failure.file}: not formatted`;
    case 'lint':
      return `${failure.file}:${failure.line}  error  ${failure.message}${
        failure.rule === null ? '' : `  ${failure.rule}`
      }`;
    case 'spelling':
      return `${failure.file}:${failure.line} - Unknown word (${failure.word})`;
    case 'test':
      return `FAIL ${failure.file.split('/').pop()} > ${failure.name}${
        failure.expected === null
          ? `: ${failure.message}`
          : `, expected ${failure.expected}, received ${failure.received ?? 'nothing'}`
      }`;
    case 'type':
      return `${failure.file}(${failure.line}): error ${failure.message}`;
  }
};

const shortSha = (sha: string): string => sha.slice(0, 7);

/**
 * The tab activity, the CI runs, the review cards, the toasts and the log line one event adds.
 */
export const reduceActivity = (
  before: BoardState,
  after: BoardState,
  event: RunEvent,
  log: number,
  display: number,
): Activity => {
  let activity = after.activity;

  const pullRequestOf = (agentId: null | string): null | number =>
    agentId === null
      ? null
      : (after.agents.find(agent => agent.id === agentId)?.pullRequest ?? null);

  switch (event.kind) {
    case 'agent.activity': {
      const target = event.target;
      if (!/[./]/.test(target) || /\s/.test(target)) {
        return activity;
      }
      return dossier(activity, event.agentId, entry =>
        event.tool === 'Read' || event.tool === 'Grep'
          ? { ...entry, filesRead: addOnce(entry.filesRead, target) }
          : event.tool === 'Edit' || event.tool === 'Write'
            ? { ...entry, filesWritten: addOnce(entry.filesWritten, target) }
            : entry,
      );
    }
    case 'agent.finished':
      return line(touch(activity, 'agents', display), {
        agentId: event.agentId,
        display,
        kind: 'agent',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text: `finished (${event.status}) after ${Math.round(event.wallSeconds / 60)} min`,
        tone: event.status === 'completed' ? 'good' : 'warn',
      });
    case 'agent.launched': {
      activity = dossier(activity, event.agentId, entry => ({
        ...entry,
        currentSkill: event.skill ?? lookup(SkillOfType, event.agentType) ?? '',
        effort: event.effort ?? null,
        skill: event.skill ?? lookup(SkillOfType, event.agentType) ?? 'pr-managing',
      }));
      const previous = [...before.agents]
        .reverse()
        .find(
          agent =>
            event.pullRequest !== null &&
            agent.pullRequest === event.pullRequest &&
            agent.id !== event.agentId,
        );
      activity = {
        ...activity,
        handoffs: [
          ...activity.handoffs.filter(entry => display - entry.display < 6),
          {
            display,
            fromAgent: previous?.id ?? null,
            pullRequest: event.pullRequest,
            text:
              previous === undefined
                ? `session dispatched ${event.agentType}`
                : `${previous.type} hands #${event.pullRequest} to ${event.agentType}`,
            toAgent: event.agentId,
          },
        ],
      };
      activity = touch(activity, 'agents', display);
      return line(activity, {
        agentId: event.agentId,
        display,
        kind: 'agent',
        log,
        pullRequest: event.pullRequest,
        text: `${event.agentType} launched: ${event.description}`,
        tone: 'info',
      });
    }
    case 'agent.moved':
      return dossier(activity, event.agentId, entry => ({
        ...entry,
        currentSkill: event.skill ?? lookup(SkillOfStation, event.station) ?? entry.currentSkill,
      }));
    case 'agent.progress':
      return dossier(activity, event.agentId, entry =>
        /push/i.test(event.state)
          ? reach(entry, 'push', display)
          : event.state.includes('CI')
            ? reach(reach(entry, 'push', display), 'ci', display)
            : entry,
      );
    case 'agent.said':
      return line(touch(activity, 'agents', display), {
        agentId: event.agentId,
        display,
        kind: 'agent',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text: `"${event.text}"`,
        tone: 'info',
      });
    case 'caption':
    case 'chat.answered':
    case 'chat.message':
    case 'chat.plan':
    case 'chat.prompt':
    case 'chat.question':
    case 'chat.turn':
    case 'commit.run':
    case 'developer.joined':
    case 'developer.left':
    case 'gate.advised':
    case 'issue.state':
    case 'judge.run':
    case 'ledger':
    case 'metrics':
    case 'node.ended':
    case 'node.rules':
    case 'node.started':
    case 'node.state':
    case 'node.step':
    case 'owed.changed':
    case 'prose.deferred':
    case 'run.finished':
    case 'run.paused':
    case 'run.started':
    case 'session.state':
    case 'stop.run':
    case 'unattended':
      return activity;
    case 'chat.tool': {
      const row = callOf(event, display);
      // A call an agent made is named after it, as `agent:call`.
      const caller = event.id.slice(0, Math.max(0, event.id.lastIndexOf(':'))) || event.developer;
      if (row === null && lookup(activity.dossiers, caller) === undefined) {
        return activity;
      }
      return dossier(activity, caller, entry => ({
        ...entry,
        calls:
          row === null
            ? entry.calls.filter(({ id }) => id !== event.id)
            : withCall(entry.calls, row),
      }));
    }
    case 'check.run': {
      const checkStage = event.stage;
      if (checkStage !== undefined && event.agentId !== null) {
        activity = dossier(activity, event.agentId, entry =>
          checked(reach(entry, checkStage, display), checkStage, event, display),
        );
      }
      if (event.check !== 'ci') {
        return line(touch(activity, 'agents', display), {
          agentId: event.agentId,
          display,
          kind: 'agent',
          log,
          pullRequest: event.pullRequest ?? pullRequestOf(event.agentId),
          text: `${event.check} ${event.state}${
            event.detail === undefined ? '' : `: ${event.detail}`
          }`,
          tone: event.state === 'failed' ? 'bad' : event.state === 'passed' ? 'good' : 'info',
        });
      }
      if (event.state === 'failed') {
        activity = { ...activity, failedCi: event.pullRequest };
      }
      const hasRuns = activity.ciRuns.some(run => run.pullRequest === event.pullRequest);
      if (hasRuns || event.state !== 'failed') {
        return activity;
      }
      activity = toast(touch(activity, 'ci', display, true), {
        display,
        pullRequest: event.pullRequest,
        text: event.detail ?? 'a check failed',
        title: `CI failed on #${event.pullRequest}`,
        tone: 'bad',
      });
      return line(activity, {
        agentId: null,
        display,
        kind: 'ci',
        log,
        pullRequest: event.pullRequest,
        text: `CI failed: ${event.detail ?? ''}`,
        tone: 'bad',
      });
    }
    case 'ci.job': {
      activity = updateRun(activity, event.runId, run =>
        updateJob({ ...run, changedDisplay: display }, event.job, job => ({
          ...job,
          changedDisplay: display,
          durationMs: event.durationMs ?? job.durationMs,
          startedLog: event.state === 'started' ? log : job.startedLog,
          state: event.state,
          steps:
            event.state === 'cancelled'
              ? job.steps.map(step =>
                  step.state === 'pending' || step.state === 'started'
                    ? { ...step, state: 'skipped' }
                    : step,
                )
              : job.steps,
        })),
      );
      return touch(activity, 'ci', display, event.state === 'failed');
    }
    case 'ci.run': {
      if (event.state === 'started') {
        const run: CiRunRow = {
          attempt: event.attempt,
          changedDisplay: display,
          endedDisplay: null,
          endedLog: null,
          jobs: event.jobs.map(job => ({
            changedDisplay: display,
            durationMs: null,
            id: job.id,
            name: job.name,
            needs: job.needs,
            startedLog: null,
            state: 'queued',
            steps: job.steps.map((name, index) => ({
              changedDisplay: display,
              durationMs: null,
              failures: [],
              index,
              name,
              output: [],
              startedLog: null,
              state: 'pending',
            })),
          })),
          pullRequest: event.pullRequest,
          runId: event.runId,
          sha: event.sha,
          startedDisplay: display,
          startedLog: log,
          state: 'started',
          workspaces: event.workspaces,
        };
        activity = {
          ...activity,
          ciRuns: [...activity.ciRuns.filter(entry => entry.runId !== event.runId), run],
        };
        activity = touch(activity, 'ci', display);
        return line(activity, {
          agentId: null,
          display,
          kind: 'ci',
          log,
          pullRequest: event.pullRequest,
          text: `CI run ${
            event.attempt > 1 ? `attempt ${event.attempt} ` : ''
          }started on ${shortSha(event.sha)}`,
          tone: 'info',
        });
      }
      activity = updateRun(activity, event.runId, run => ({
        ...run,
        changedDisplay: display,
        endedDisplay: display,
        endedLog: log,
        state: event.state,
        workspaces: event.workspaces.length > 0 ? event.workspaces : run.workspaces,
      }));
      activity = touch(activity, 'ci', display, event.state === 'failed');
      const run = activity.ciRuns.find(entry => entry.runId === event.runId);
      const failures = run?.jobs.flatMap(job => job.steps.flatMap(step => step.failures)) ?? [];
      if (event.state === 'failed') {
        const first = failures.at(0);
        activity = toast(activity, {
          display,
          pullRequest: event.pullRequest,
          text: first === undefined ? failedOn(after, event.pullRequest) : failureLine(first),
          title: `CI failed on #${event.pullRequest}`,
          tone: 'bad',
        });
      }
      return line(activity, {
        agentId: null,
        display,
        kind: 'ci',
        log,
        pullRequest: event.pullRequest,
        text:
          event.state === 'passed'
            ? `CI passed on ${shortSha(event.sha)}: every job green`
            : event.state === 'failed'
              ? `CI failed on ${shortSha(event.sha)}: ${plural(failures.length, 'failure')}`
              : `CI run on ${shortSha(event.sha)} cancelled`,
        tone: event.state === 'passed' ? 'good' : event.state === 'failed' ? 'bad' : 'warn',
      });
    }
    case 'ci.step': {
      activity = updateRun(activity, event.runId, run =>
        updateJob({ ...run, changedDisplay: display }, event.job, job => ({
          ...job,
          changedDisplay: display,
          steps: job.steps.map(step =>
            step.index === event.index
              ? {
                  ...step,
                  changedDisplay: display,
                  durationMs: event.durationMs ?? step.durationMs,
                  failures: event.failures.length > 0 ? event.failures : step.failures,
                  output: event.output.length > 0 ? event.output : step.output,
                  startedLog: event.state === 'started' ? log : step.startedLog,
                  state: event.state,
                }
              : step,
          ),
        })),
      );
      activity = touch(activity, 'ci', display, event.state === 'failed');
      if (event.state !== 'failed') {
        return activity;
      }
      const firstFailure = event.failures.at(0);
      return line(activity, {
        agentId: null,
        display,
        kind: 'ci',
        log,
        pullRequest: event.pullRequest,
        text: `${event.step} failed: ${
          firstFailure === undefined ? (event.output[0] ?? '') : failureLine(firstFailure)
        }`,
        tone: 'bad',
      });
    }
    case 'code.written': {
      // A file outside the checkout, such as a pull request's body under /tmp, is not code.
      if (event.file.startsWith('/')) {
        return activity;
      }
      activity = dossier(activity, event.agentId, entry => {
        const previous = entry.writes.find(write => write.file === event.file);
        const row: WriteRow = {
          count: (previous?.count ?? 0) + (event.stage === 'written' ? 1 : 0),
          file: event.file,
          heldDisplay: event.stage === 'held' ? display : (previous?.heldDisplay ?? null),
          lines: event.lines,
          tool: event.tool,
          writtenDisplay: event.stage === 'written' ? display : (previous?.writtenDisplay ?? null),
        };
        const writes =
          previous === undefined
            ? [...entry.writes, row]
            : entry.writes.map(write => (write === previous ? row : write));
        const next = { ...entry, filesWritten: addOnce(entry.filesWritten, event.file), writes };
        return event.stage === 'held'
          ? reach({ ...next, holds: next.holds + 1 }, 'write-gate', display)
          : reach(reach(next, 'write-gate', display), 'after-write', display);
      });
      return line(touch(activity, 'code', display), {
        agentId: event.agentId,
        display,
        kind: 'code',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text:
          event.stage === 'held'
            ? `${event.tool} of ${event.file.split('/').pop()} held by the write gate`
            : `wrote ${event.file.split('/').pop()} (${plural(event.lines, 'line')})`,
        tone: event.stage === 'held' ? 'warn' : 'info',
      });
    }
    case 'decision':
      return line(activity, {
        agentId: null,
        display,
        kind: 'run',
        log,
        pullRequest: null,
        text: `autopilot chose "${event.chosen}" for ${event.question}`,
        tone: 'info',
      });
    case 'finding.dismissed': {
      const row = lookup(activity.findings, event.id);
      if (row === undefined) {
        return activity;
      }
      return line(
        touch(
          {
            ...activity,
            findings: {
              ...activity.findings,
              [event.id]: { ...row, fixed: { by: 'dismissed', display, stage: event.stage } },
            },
          },
          'code',
          display,
        ),
        {
          agentId: row.agentId,
          display,
          kind: 'code',
          log,
          pullRequest: pullRequestOf(row.agentId),
          text: `${ToolName[row.tool]} ${row.rule} in ${baseName(row.file)} dismissed`,
          tone: 'info',
        },
      );
    }
    case 'finding.fixed': {
      const row = lookup(activity.findings, event.id);
      if (row === undefined) {
        return activity;
      }
      activity = {
        ...activity,
        findings: {
          ...activity.findings,
          [event.id]: {
            ...row,
            defect: row.defect ?? event.defect ?? null,
            fixed: { by: event.by, display, stage: event.stage },
            injected: row.injected || event.injected === true,
          },
        },
      };
      const who =
        event.by === 'formatter'
          ? 'the formatter'
          : event.by === 'autofix'
            ? 'an autofix'
            : 'the agent';
      return line(touch(activity, 'code', display), {
        agentId: row.agentId,
        display,
        kind: 'code',
        log,
        pullRequest: pullRequestOf(row.agentId),
        text: `${ToolName[row.tool]} ${row.rule} in ${row.file.split('/').pop()} fixed by ${
          who
        } at ${StageName[event.stage]}`,
        tone: 'good',
      });
    }
    case 'finding.raised': {
      const row: FindingRow = {
        ...event,
        defect: event.defect ?? null,
        fixed: null,
        injected: event.injected ?? false,
        pullRequest: event.agentId === null && event.stage === 'ci' ? activity.failedCi : null,
        raisedDisplay: display,
      };
      activity = { ...activity, findings: { ...activity.findings, [event.id]: row } };
      if (event.agentId !== null) {
        activity = dossier(activity, event.agentId, entry =>
          reach({ ...entry, findings: [...entry.findings, event.id] }, event.stage, display),
        );
      }
      return line(touch(activity, 'code', display, event.severity === 'error'), {
        agentId: event.agentId,
        display,
        kind: 'code',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text: `${event.injected === true ? '⚑ planted · ' : ''}${ToolName[event.tool]} at ${
          StageName[event.stage]
        }: ${event.file.split('/').pop()}:${event.line} ${event.rule} ${event.message}`,
        tone: event.severity === 'error' ? 'bad' : 'warn',
      });
    }
    case 'fix.applied':
      return line(activity, {
        agentId: event.agentId,
        display,
        kind: 'agent',
        log,
        pullRequest: event.pullRequest,
        text: `repaired: ${event.what}`,
        tone: 'good',
      });
    case 'gate.held':
      return line(touch(activity, 'agents', display), {
        agentId: event.agentId,
        display,
        kind: 'rules',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text: `write gate held ${event.file.split('/').pop()} until ${plural(
          event.rules.length,
          'rule',
        )} are read`,
        tone: 'warn',
      });
    case 'gate.released':
      return line(activity, {
        agentId: event.agentId,
        display,
        kind: 'rules',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text: `write gate released ${event.file.split('/').pop()}`,
        tone: 'good',
      });
    case 'guard': {
      if (event.decision !== 'deny') {
        return activity;
      }
      activity = toast(activity, {
        display,
        pullRequest: pullRequestOf(event.agentId),
        text: event.summary.replace(/ refused$/, ''),
        title: 'Guardrail refused',
        tone: 'bad',
      });
      return line(activity, {
        agentId: event.agentId,
        display,
        kind: 'guard',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text: `${event.hook} refused: ${event.summary}`,
        tone: 'bad',
      });
    }
    case 'human.input':
      return line(activity, {
        agentId: null,
        display,
        kind: 'run',
        log,
        pullRequest: null,
        text: `${event.author} typed: "${event.text}"`,
        tone: 'info',
      });
    case 'pr.stage':
      return touch(activity, 'prs', display);
    case 'pr.state': {
      const previous = lookup(before.pullRequests, event.pullRequest);
      activity = touch(activity, 'prs', display);
      if (event.conflict !== '' && (previous === undefined || previous.conflict === '')) {
        const other = Object.values(after.pullRequests).find(
          row => row.number !== event.pullRequest && row.conflict === event.conflict && !row.merged,
        );
        activity = toast(touch(activity, 'prs', display, true), {
          display,
          pullRequest: event.pullRequest,
          text:
            other === undefined
              ? `both edit ${baseName(event.conflict)}`
              : `#${event.pullRequest} and #${other.number} both edit ${event.conflict}`,
          title: `Conflict on #${event.pullRequest}`,
          tone: 'bad',
        });
        activity = line(activity, {
          agentId: null,
          display,
          kind: 'pr',
          log,
          pullRequest: event.pullRequest,
          text: `conflict in ${event.conflict}`,
          tone: 'bad',
        });
      }
      if (previous === undefined) {
        return line(activity, {
          agentId: null,
          display,
          kind: 'pr',
          log,
          pullRequest: event.pullRequest,
          text: `opened: ${event.title}`,
          tone: 'info',
        });
      }
      if (event.merged && !previous.merged) {
        return line(activity, {
          agentId: null,
          display,
          kind: 'pr',
          log,
          pullRequest: event.pullRequest,
          text: `merged into ${event.base}`,
          tone: 'good',
        });
      }
      return activity;
    }
    case 'review.posted': {
      const comments: ReviewComment[] =
        event.comments ??
        event.findings.map((finding, index) => ({
          body: finding.text,
          excerpt: [],
          file: '',
          id: `${event.pullRequest}-${activity.reviewCards.length}-${index}`,
          line: 0,
          severity: finding.severity,
        }));
      const card: ReviewCard = {
        changedDisplay: display,
        id: `${event.pullRequest}-${activity.reviewCards.length}`,
        postedDisplay: display,
        postedLog: log,
        pullRequest: event.pullRequest,
        reviewer: event.reviewer,
        reviewerKind: event.reviewerKind ?? 'agent',
        summary: event.summary ?? null,
        threads: comments.map(comment => ({
          ...comment,
          answeredDisplay: null,
          by: '',
          outcome: null,
          reply: '',
          sha: null,
        })),
        verdict: event.verdict,
      };
      activity = touch(
        { ...activity, reviewCards: [...activity.reviewCards, card] },
        'reviews',
        display,
        event.verdict === 'REQUEST_CHANGES',
      );
      if (event.verdict === 'REQUEST_CHANGES') {
        const worst = comments.find(comment => comment.severity === 'high') ?? comments.at(0);
        activity = toast(activity, {
          display,
          pullRequest: event.pullRequest,
          text:
            worst === undefined
              ? plural(comments.length, 'comment')
              : `${plural(comments.length, 'comment')}, worst: ${worst.body}`,
          title: `Changes requested on #${event.pullRequest}`,
          tone: 'warn',
        });
      }
      const verdict =
        event.verdict === 'APPROVE'
          ? 'approved'
          : event.verdict === 'REQUEST_CHANGES'
            ? 'requested changes'
            : 'commented';
      return line(activity, {
        agentId: null,
        display,
        kind: 'review',
        log,
        pullRequest: event.pullRequest,
        text: `review ${verdict}${
          comments.length > 0 ? ` · ${plural(comments.length, 'comment')}` : ''
        }`,
        tone:
          event.verdict === 'APPROVE'
            ? 'good'
            : event.verdict === 'REQUEST_CHANGES'
              ? 'warn'
              : 'info',
      });
    }
    case 'rule.read':
      activity = dossier(activity, event.agentId, entry => ({
        ...entry,
        rules: addOnce(entry.rules, event.title),
      }));
      return line(activity, {
        agentId: event.agentId,
        display,
        kind: 'rules',
        log,
        pullRequest: pullRequestOf(event.agentId),
        text: `read the rule "${event.title}"`,
        tone: 'info',
      });
    case 'thread.replied': {
      const cards = activity.reviewCards.slice();

      const words = (text: string): Set<string> =>
        new Set(
          text
            .toLowerCase()
            .split(/\W+/)
            .filter(word => word.length > 3),
        );

      const wanted = words(event.text);
      let target: null | {
        card: ReviewCard;
        cardIndex: number;
        thread: ReviewThread;
        threadIndex: number;
      } = null;
      let best = -1;
      for (let cardIndex = cards.length - 1; cardIndex >= 0; cardIndex -= 1) {
        const card = cards.at(cardIndex);
        if (card?.pullRequest !== event.pullRequest) {
          continue;
        }
        for (const [threadIndex, thread] of card.threads.entries()) {
          if (thread.outcome !== null && thread.outcome !== 'open') {
            continue;
          }
          if (event.commentId !== undefined) {
            if (thread.id === event.commentId) {
              target = { card, cardIndex, thread, threadIndex };
              best = 99;
            }
            continue;
          }
          const body = words(`${thread.body} ${thread.file}`);
          const score = [...wanted].filter(word => body.has(word)).length;
          if (score > best) {
            best = score;
            target = { card, cardIndex, thread, threadIndex };
          }
        }
      }
      if (target !== null) {
        const threads = target.card.threads.slice();
        threads[target.threadIndex] = {
          ...target.thread,
          answeredDisplay: display,
          by: event.by ?? 'pr-writer',
          outcome: event.outcome,
          reply: event.reply ?? event.text,
          sha: event.sha,
        };
        cards[target.cardIndex] = { ...target.card, changedDisplay: display, threads };
        activity = { ...activity, reviewCards: cards };
      }
      activity = touch(activity, 'reviews', display);
      return line(activity, {
        agentId: null,
        display,
        kind: 'review',
        log,
        pullRequest: event.pullRequest,
        text:
          event.outcome === 'fixed'
            ? `thread fixed in ${event.sha ?? ''}: ${event.text}`
            : event.outcome === 'declined'
              ? `thread declined: ${event.text}`
              : `thread left open for a person: ${event.text}`,
        tone: event.outcome === 'fixed' ? 'good' : 'warn',
      });
    }
  }
};

/**
 * The toasts showing at `display`, newest last.
 */
export const liveToasts = (activity: Activity, display: number): Toast[] =>
  activity.toasts.filter(
    entry => display >= entry.display && display - entry.display < ToastSeconds,
  );

/**
 * The latest run of each pull request, keyed by number.
 */
export const latestRuns = (activity: Activity): Map<number, CiRunRow> => {
  const runs = new Map<number, CiRunRow>();
  for (const run of activity.ciRuns) {
    runs.set(run.pullRequest, run);
  }
  return runs;
};

export const severityRank: Record<Severity, number> = { high: 0, low: 2, medium: 1 };

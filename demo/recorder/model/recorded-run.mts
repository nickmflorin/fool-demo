import type { GuardDecision } from './constants.mts';
import type { RuleTitles as RuleTitlesModel } from './rule-titles.mts';
import type {
  ActivityRecord,
  AgentTranscriptGain,
  DerivedRunEvent,
  PendingLaunch,
  RunAgent,
  RunCounts,
  RunDraft,
  RunEventBody,
  RunOpening,
  RunStep,
} from './types.mts';
import type { RunCheckName } from '../config/run-recording.mts';
import type { DateTime } from 'luxon';

import {
  AgentTypeStations,
  CheckCommandPatterns,
  RunCheckName as CheckName,
  FileWritingTools,
  LeadAgentType,
  PullRequestMergingTools,
  PullRequestOpeningTools,
  ReadingAgentProgress,
  RecordedRunLabel,
  RunStation,
  StationCommitFixes,
  UnattendedCommandPatterns,
  WriterBriefStations,
  WritingAgentProgress,
  WritingAgentTypes,
} from '../config/run-recording.mts';

import {
  ActivityPhase,
  ActivityRecordType,
  HookOutcomeDecision,
  RecordedCheckState,
  RunEventKind,
  RunEventSource,
} from './constants.mts';
import { RuleTitles } from './rule-titles.mts';

type ToolRecord = Extract<ActivityRecord, { type: typeof ActivityRecordType.Tool }>;
type HookRecord = Extract<ActivityRecord, { type: typeof ActivityRecordType.Hook }>;
type CheckRecord = Extract<ActivityRecord, { type: typeof ActivityRecordType.Check }>;
type ActorRecord = Exclude<ActivityRecord, CheckRecord>;

interface RecordedRunState {
  readonly agents: ReadonlyMap<string, RunAgent>;
  readonly counted: ReadonlyMap<string, RunCounts>;
  readonly pending: readonly PendingLaunch[];
}

const LeadDescription = 'The session that conducts the run';
const ShellTool = 'Bash';
const ReadTool = 'Read';
const LintToolPrefix = 'mcp__eslint__';
const WriterAgentType = 'pr-writer';
const ImplementerAgentType = 'issue-implementer';
const IssuePattern = /\bissue\s+#?(\d+)/i;
const PullRequestPattern = /\b(?:pull request|PR)\s+#?(\d+)/i;
const PullRequestUrlPattern = /\/pulls?\/(\d+)/;
const CommitPattern = /\bgit\b[^|;&]*\bcommit\b/;
const CommitSubjectPattern = /\bcommit\b[^|;&]*?-m\s+(['"])(.+?)\1/;
const PushPattern = /\bgit\b[^|;&]*\bpush\b/;
const MergePattern = /\bpulls\/\d+\/merge\b|\bgh\b[^|;&]*\bpr\b[^|;&]*\bmerge\b/;
const Reading = 'reading';
const Writing = 'writing';
const Pushing = 'pushing';
const Done = 'done';

const numberIn = (pattern: RegExp, text: string): null | number => {
  const digits = pattern.exec(text)?.at(1);
  return digits === undefined ? null : Number(digits);
};

const CheckFailures = {
  [RecordedCheckState.Failed]: true,
  [RecordedCheckState.Passed]: false,
  [RecordedCheckState.Started]: null,
} as const satisfies Record<RecordedCheckState, boolean | null>;

const FailedCheckFix = 'committed a fix';

const progressOf = (agentType: string): readonly string[] =>
  WritingAgentTypes.has(agentType) ? WritingAgentProgress : ReadingAgentProgress;

const stationOf = (agentType: string, brief: string): null | RunStation =>
  (agentType === WriterAgentType
    ? WriterBriefStations.find(({ pattern }) => pattern.test(brief))?.station
    : undefined) ??
  AgentTypeStations[agentType] ??
  null;

const checkOf = ({ target, tool }: ToolRecord): null | RunCheckName => {
  if (tool.startsWith(LintToolPrefix)) {
    return CheckName.Lint;
  }
  return tool === ShellTool
    ? (CheckCommandPatterns.find(({ pattern }) => pattern.test(target))?.check ?? null)
    : null;
};

const countsOf = ({ hooksFired, rulesRead, tokens, toolCalls }: RunCounts): RunCounts => ({
  hooksFired,
  rulesRead,
  tokens,
  toolCalls,
});

const isSameCount = (one: RunCounts, other: RunCounts | undefined): boolean =>
  one.hooksFired === other?.hooksFired &&
  one.rulesRead === other.rulesRead &&
  one.tokens === other.tokens &&
  one.toolCalls === other.toolCalls;

/**
 * Follows the agents of a run through the records the hooks wrote, and derives the events the
 * dashboard reads from each record in turn.
 */
export class RecordedRun {
  /**
   * The agents seen so far, the sessions among them, in the order they were first seen.
   */
  public get agents(): readonly RunAgent[] {
    return [...this.#state.agents.values()];
  }
  readonly #state: RecordedRunState;
  readonly #titles: RuleTitlesModel;

  private constructor(state: RecordedRunState, titles: RuleTitlesModel) {
    this.#state = state;
    this.#titles = titles;
  }

  /**
   * Derives the first event of a run's log.
   */
  public static opening(opening: RunOpening, now: DateTime<true>): DerivedRunEvent {
    return {
      at: now.toUTC().toISO(),
      body: {
        ...opening,
        kind: RunEventKind.RunStarted,
        label: RecordedRunLabel,
        runDate: now.toISODate(),
      },
      source: RunEventSource.Hook,
    };
  }

  /**
   * Constructs a run no record has reached yet.
   */
  public static starting(titles: RuleTitlesModel): RecordedRun {
    return new RecordedRun({ agents: new Map(), counted: new Map(), pending: [] }, titles);
  }

  /**
   * Ends the run: finishes every agent still running as stopped, and derives the log's last event.
   */
  public closing(at: string): RunStep<RecordedRun> {
    const draft = this.draft();
    for (const agent of this.agents) {
      this.finish(draft, { agentId: agent.agentId, at, status: 'stopped' });
    }
    draft.bodies.push({ kind: RunEventKind.RunFinished });
    return this.settled(draft, at);
  }

  /**
   * Derives a metrics event for each agent whose counts changed since the last one, and one for
   * the whole run where any did.
   */
  public counting(at: string): RunStep<RecordedRun> {
    const counted = new Map(this.#state.counted);
    const bodies: RunEventBody[] = [];
    for (const agent of this.agents) {
      if (!isSameCount(agent, counted.get(agent.agentId))) {
        counted.set(agent.agentId, countsOf(agent));
        bodies.push({ ...countsOf(agent), agentId: agent.agentId, kind: RunEventKind.Metrics });
      }
    }
    if (bodies.length > 0) {
      const total = this.agents.reduce<RunCounts>(
        (sum, agent) => ({
          hooksFired: sum.hooksFired + agent.hooksFired,
          rulesRead: sum.rulesRead + agent.rulesRead,
          tokens: sum.tokens + agent.tokens,
          toolCalls: sum.toolCalls + agent.toolCalls,
        }),
        { hooksFired: 0, rulesRead: 0, tokens: 0, toolCalls: 0 },
      );
      bodies.push({ ...total, agentId: null, kind: RunEventKind.Metrics });
    }
    return {
      events: bodies.map(body => ({ at, body, source: RunEventSource.Hook })),
      next: new RecordedRun({ ...this.#state, counted }, this.#titles),
    };
  }

  /**
   * Takes what an agent's transcript gained: the tokens it spent and the last thing it said.
   */
  public hearing({ agentId, at, said, usage }: AgentTranscriptGain): RunStep<RecordedRun> {
    const draft = this.draft();
    const agent = draft.agents.get(agentId);
    if (agent !== undefined) {
      let { lastRequest, tokens } = agent;
      for (const [id, spent] of usage) {
        tokens += lastRequest?.id === id ? spent - lastRequest.tokens : spent;
        lastRequest = { id, tokens: spent };
      }
      draft.agents.set(agentId, { ...agent, lastRequest, tokens });
      if (said !== null) {
        draft.bodies.push({ agentId, kind: RunEventKind.AgentSaid, text: said });
      }
    }
    return this.settled(draft, at);
  }

  /**
   * Takes one activity record and derives the events it stands for.
   */
  public taking(record: ActivityRecord): RunStep<RecordedRun> {
    const draft = this.draft();
    switch (record.type) {
      case ActivityRecordType.Agent: {
        if (record.phase === ActivityPhase.Start) {
          this.actor(draft, record);
        } else {
          this.finish(draft, {
            agentId: record.agentId ?? record.session,
            at: record.at,
            status: 'completed',
          });
        }
        break;
      }
      case ActivityRecordType.Check: {
        this.check(draft, record);
        break;
      }
      case ActivityRecordType.Code: {
        const { agentId } = this.actor(draft, record);
        draft.bodies.push({ ...record.event, agentId: record.event.agentId ?? agentId });
        break;
      }
      case ActivityRecordType.Decision: {
        draft.bodies.push(
          {
            by: 'autopilot',
            chosen: record.chosen,
            kind: RunEventKind.Decision,
            question: record.question,
          },
          {
            agentId: record.session,
            kind: RunEventKind.Unattended,
            what: `answered "${record.question}" with "${record.chosen}"`,
          },
        );
        break;
      }
      case ActivityRecordType.Hook: {
        this.hook(draft, record);
        break;
      }
      case ActivityRecordType.Parked: {
        const parked = record.pullRequests.map(number => `#${String(number)}`).join(', ');
        draft.bodies.push({
          agentId: record.session,
          kind: RunEventKind.Unattended,
          what:
            `parked ${parked === '' ? 'the work' : parked} on a question autopilot does not ` +
            `answer (${record.reason}): "${record.question}"`,
        });
        break;
      }
      case ActivityRecordType.Session: {
        if (record.phase === ActivityPhase.Start) {
          this.actor(draft, record);
        } else {
          this.finish(draft, { agentId: record.session, at: record.at, status: 'completed' });
        }
        break;
      }
      case ActivityRecordType.Tool: {
        this.tool(draft, record);
        break;
      }
    }
    return this.settled(draft, record.at);
  }

  private actor(draft: RunDraft, record: ActorRecord): RunAgent {
    const agentId = record.agentId ?? record.session;
    const known = draft.agents.get(agentId);
    if (known !== undefined) {
      return known;
    }
    const agentType = record.agentId === null ? LeadAgentType : (record.agentType ?? 'agent');
    const index = draft.pending.findIndex(launch => launch.agentType === agentType);
    const launch = record.agentId === null ? undefined : draft.pending.splice(index, 1).at(0);
    const brief = `${launch?.description ?? ''} ${launch?.prompt ?? ''}`;
    const station = stationOf(agentType, brief);
    const agent: RunAgent = {
      agentId,
      agentType,
      cwd: null,
      hasFailedCheck: false,
      heldFiles: [],
      hooksFired: 0,
      isFinished: false,
      issue: numberIn(IssuePattern, brief),
      lastRequest: null,
      launchedAt: record.at,
      progress: 0,
      pullRequest: numberIn(PullRequestPattern, brief),
      rulesRead: 0,
      session: record.session,
      station,
      tokens: 0,
      toolCalls: 0,
      transcript: 'transcript' in record ? record.transcript : null,
    };
    draft.agents.set(agentId, agent);
    draft.bodies.push({
      agentId,
      agentType,
      description: launch?.description ?? (record.agentId === null ? LeadDescription : ''),
      issue: agent.issue,
      kind: RunEventKind.AgentLaunched,
      model: launch?.model ?? ('model' in record ? (record.model ?? '') : ''),
      pullRequest: agent.pullRequest,
    });
    if (station !== null) {
      this.move(draft, agent, station);
    }
    return this.progress(draft, agentId, Reading);
  }

  private check(draft: RunDraft, record: CheckRecord): void {
    const agent = [...draft.agents.values()]
      .filter(candidate => !candidate.isFinished && candidate.cwd === record.cwd)
      .at(-1);
    draft.bodies.push({
      agentId: agent?.agentId ?? null,
      check: record.check,
      ...(record.detail === null ? {} : { detail: record.detail }),
      kind: RunEventKind.CheckRun,
      pullRequest: agent?.pullRequest ?? null,
      state: record.state,
    });
    if (agent !== undefined) {
      draft.agents.set(agent.agentId, {
        ...agent,
        hasFailedCheck: CheckFailures[record.state] ?? agent.hasFailedCheck,
      });
    }
  }

  private draft(): RunDraft {
    return { agents: new Map(this.#state.agents), bodies: [], pending: [...this.#state.pending] };
  }

  private finish(
    draft: RunDraft,
    { agentId, at, status }: { agentId: string; at: string; status: 'completed' | 'stopped' },
  ): void {
    const agent = draft.agents.get(agentId);
    if (agent === undefined || agent.isFinished) {
      return;
    }
    const finished = this.progress(draft, agentId, Done);
    draft.agents.set(agentId, { ...finished, isFinished: true });
    draft.bodies.push({
      agentId,
      kind: RunEventKind.AgentFinished,
      status,
      tokensRead: agent.tokens > 0 ? agent.tokens : null,
      wallSeconds: Math.max(0, Math.round((Date.parse(at) - Date.parse(agent.launchedAt)) / 1000)),
    });
  }

  private hook(draft: RunDraft, record: HookRecord): void {
    const agent = this.actor(draft, record);
    let { heldFiles } = agent;

    const guarded = (decision: GuardDecision): void => {
      draft.bodies.push({
        agentId: record.agentId,
        decision,
        hook: record.hook,
        kind: RunEventKind.Guard,
        summary: record.summary,
        tool: record.tool ?? '',
      });
    };

    switch (record.decision) {
      case HookOutcomeDecision.Advise: {
        if (record.tool !== null) {
          guarded(record.decision);
        }
        break;
      }
      case HookOutcomeDecision.Deny: {
        if (record.file !== null && record.rules.length > 0) {
          heldFiles = heldFiles.includes(record.file) ? heldFiles : [...heldFiles, record.file];
          draft.bodies.push({
            agentId: agent.agentId,
            file: record.file,
            kind: RunEventKind.GateHeld,
            rules: record.rules.map(rule => ({ id: rule, title: this.#titles.titleOf(rule) })),
          });
        }
        guarded(record.decision);
        break;
      }
      case HookOutcomeDecision.Hold: {
        guarded(record.decision);
        break;
      }
      case HookOutcomeDecision.Pass: {
        break;
      }
    }
    draft.agents.set(agent.agentId, { ...agent, heldFiles, hooksFired: agent.hooksFired + 1 });
  }

  private move(draft: RunDraft, agent: RunAgent, station: RunStation, pullRequest?: number): void {
    const moved = { ...agent, pullRequest: pullRequest ?? agent.pullRequest, station };
    draft.agents.set(agent.agentId, moved);
    draft.bodies.push({
      agentId: agent.agentId,
      issue: moved.issue,
      kind: RunEventKind.AgentMoved,
      pullRequest: moved.pullRequest,
      station,
    });
  }

  private progress(draft: RunDraft, agentId: string, state: string): RunAgent {
    const agent = draft.agents.get(agentId);
    if (agent === undefined) {
      throw new Error(`no agent ${agentId} is followed, so it has no progress to record`);
    }
    const states = progressOf(agent.agentType);
    const index = states.indexOf(state);
    if (index <= agent.progress) {
      return agent;
    }
    const progressed = { ...agent, progress: index };
    draft.agents.set(agentId, progressed);
    draft.bodies.push({
      agentId,
      kind: RunEventKind.AgentProgress,
      state,
      step: index + 1,
      steps: states.length,
    });
    return progressed;
  }

  private settled(draft: RunDraft, at: string): RunStep<RecordedRun> {
    return {
      events: draft.bodies.map(body => ({ at, body, source: RunEventSource.Hook })),
      next: new RecordedRun(
        { agents: draft.agents, counted: this.#state.counted, pending: draft.pending },
        this.#titles,
      ),
    };
  }

  private shellDone(draft: RunDraft, record: ToolRecord, agentId: string): void {
    const agent = this.progress(draft, agentId, Reading);
    const command = record.target;
    const fix = agent.hasFailedCheck
      ? FailedCheckFix
      : agent.station === null
        ? null
        : StationCommitFixes[agent.station];
    if (CommitPattern.test(command) && fix !== null) {
      draft.agents.set(agentId, { ...agent, hasFailedCheck: false });
      draft.bodies.push({
        agentId,
        kind: RunEventKind.FixApplied,
        pullRequest: agent.pullRequest,
        what: CommitSubjectPattern.exec(command)?.at(2) ?? fix,
      });
    }
    if (PushPattern.test(command)) {
      const pushed = this.progress(draft, agentId, Pushing);
      if (pushed.agentType === ImplementerAgentType) {
        this.move(draft, pushed, RunStation.Draft);
      }
    }
    if (MergePattern.test(command)) {
      this.move(
        draft,
        this.progress(draft, agentId, Reading),
        RunStation.Merged,
        numberIn(PullRequestUrlPattern, command) ?? undefined,
      );
    }
    const what = UnattendedCommandPatterns.find(({ pattern }) => pattern.test(command))?.what;
    if (what !== undefined) {
      draft.bodies.push({ agentId, kind: RunEventKind.Unattended, what });
    }
  }

  private tool(draft: RunDraft, record: ToolRecord): void {
    const { agentId } = this.actor(draft, record);

    const patch = (change: Partial<RunAgent>): RunAgent => {
      const agent = { ...this.progress(draft, agentId, Reading), ...change };
      draft.agents.set(agentId, agent);
      return agent;
    };

    const check = checkOf(record);

    const checked = (state: RecordedCheckState, pullRequest: null | number): void => {
      if (check !== null) {
        draft.bodies.push({
          agentId,
          check,
          detail: record.target,
          kind: RunEventKind.CheckRun,
          pullRequest,
          state,
        });
      }
    };

    switch (record.phase) {
      case ActivityPhase.Failed: {
        const agent = patch(check === null ? {} : { hasFailedCheck: true });
        checked(RecordedCheckState.Failed, agent.pullRequest);
        break;
      }
      case ActivityPhase.Post: {
        this.toolDone(draft, record, patch(check === null ? {} : { hasFailedCheck: false }));
        checked(RecordedCheckState.Passed, draft.agents.get(agentId)?.pullRequest ?? null);
        break;
      }
      case ActivityPhase.Pre: {
        const agent = patch({ cwd: record.cwd === '' ? null : record.cwd });
        draft.agents.set(agentId, { ...agent, toolCalls: agent.toolCalls + 1 });
        draft.bodies.push({
          agentId,
          kind: RunEventKind.AgentActivity,
          target: record.target,
          tool: record.tool,
        });
        if (record.launch !== null) {
          draft.pending.push(record.launch);
        }
        checked(RecordedCheckState.Started, agent.pullRequest);
        break;
      }
    }
  }

  private toolDone(draft: RunDraft, record: ToolRecord, agent: RunAgent): void {
    const { agentId } = agent;
    const rule = record.tool === ReadTool ? RuleTitles.ruleOf(record.target) : null;
    if (rule !== null) {
      draft.agents.set(agentId, { ...agent, rulesRead: agent.rulesRead + 1 });
      draft.bodies.push({
        agentId,
        kind: RunEventKind.RuleRead,
        rule,
        title: this.#titles.titleOf(rule),
      });
    }
    if (FileWritingTools.has(record.tool)) {
      const written = this.progress(draft, agentId, Writing);
      if (written.heldFiles.includes(record.target)) {
        draft.agents.set(agentId, {
          ...written,
          heldFiles: written.heldFiles.filter(file => file !== record.target),
        });
        draft.bodies.push({ agentId, file: record.target, kind: RunEventKind.GateReleased });
      }
    }
    const opened = numberIn(PullRequestUrlPattern, record.target) ?? undefined;
    if (PullRequestOpeningTools.has(record.tool)) {
      this.move(draft, this.progress(draft, agentId, Reading), RunStation.Draft, opened);
      draft.bodies.push({ agentId, kind: RunEventKind.Unattended, what: 'opened a pull request' });
    }
    if (PullRequestMergingTools.has(record.tool)) {
      this.move(draft, this.progress(draft, agentId, Reading), RunStation.Merged, opened);
      draft.bodies.push({ agentId, kind: RunEventKind.Unattended, what: 'merged a pull request' });
    }
    if (record.tool === ShellTool) {
      this.shellDone(draft, record, agentId);
    }
  }
}

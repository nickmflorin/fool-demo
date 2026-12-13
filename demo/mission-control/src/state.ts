import type { Activity } from './activity.ts';
import type {
  Actor,
  CaptionTone,
  CheckName,
  CodeStage,
  FindingTool,
  RunEvent,
  RunLabel,
  Severity,
  Stage,
  StageStatus,
  Station,
} from './events.ts';
import type { Story } from './story.ts';
import type { WorkTree } from './tree.ts';

import { initialActivity, reduceActivity } from './activity.ts';
import { reduceGuardrails } from './guardrails.ts';
import { completed } from './live-events.ts';
import { lookup } from './lookup.ts';
import { initialStory, reduceStory } from './story.ts';
import { changeOwnerOf, initialTree, reduceTree } from './tree.ts';
import { baseName, plural, singularCounts, withoutMachine } from './words.ts';

export type Tone =
  | 'accent'
  | 'agent'
  | 'bad'
  | 'good'
  | 'muted'
  | 'teammate'
  | 'text'
  | 'warn'
  | 'you';

export interface Part {
  text: string;
  tone: Tone;
}

export interface FeedEntry {
  log: number;
  parts: Part[];
}

export interface StageCell {
  actor: Actor;
  display: number;
  progress: number;
  status: StageStatus;
}

export interface PullRequestRow {
  activeOp: null | Stage;
  author: string;
  base: string;
  baseChangedDisplay: null | number;
  behindBase: null | number;
  checks: 'failing' | 'none' | 'passing' | 'pending';
  children: number[];
  /**
   * When the checks last turned red, and what they found, in plain words.
   */
  ciFailedDisplay: null | number;
  ciReason: string;
  ciRed: boolean;
  conflict: string;
  conflictDisplay: null | number;
  head: string;
  isDraft: boolean;
  isOwn: boolean;
  issue: null | number;
  /**
   * The board lane the card sits in, the lane it slid from, and when it started sliding.
   */
  lane: Lane;
  laneFrom: Lane | null;
  laneMovedDisplay: number;
  leftOpen: boolean;
  merged: boolean;
  mergedDisplay: null | number;
  mergedLog: null | number;
  number: number;
  openedDisplay: number;
  /**
   * The lane the card's state now calls for, and since when, while it waits out
   * `LaneDwellSeconds` before moving.
   */
  pendingLane: Lane | null;
  pendingSince: number;
  progress: number;
  /**
   * Where the change sits in the merge queue, 1 landing first; null until the queue is planned.
   */
  queuePosition: null | number;
  review: 'approved' | 'changes-requested' | 'commented' | 'none';
  stages: Partial<Record<Stage, StageCell>>;
  step: string;
  text: string;
  title: string;
  unresolvedThreads: number;
}

/**
 * The lanes of the pull request board, left to right.
 */
export type Lane = 'changes' | 'ci' | 'draft' | 'merged' | 'ready' | 'review';

export const Lanes: readonly Lane[] = ['draft', 'review', 'changes', 'ci', 'ready', 'merged'];

/**
 * The lane a pull request belongs in, from its state alone.
 */
export const laneOf = (
  row: Pick<
    PullRequestRow,
    'activeOp' | 'checks' | 'isDraft' | 'merged' | 'queuePosition' | 'review' | 'unresolvedThreads'
  >,
): Lane => {
  if (row.merged) {
    return 'merged';
  }
  if (row.isDraft) {
    return 'draft';
  }
  if (row.checks === 'failing') {
    return 'ci';
  }
  if (row.review === 'changes-requested' || row.activeOp === 'address') {
    return 'changes';
  }
  if (row.checks === 'pending' || row.activeOp === 'ci' || row.activeOp === 'rebase') {
    return 'ci';
  }
  if (row.checks === 'passing' && (row.review === 'approved' || row.queuePosition !== null)) {
    return 'ready';
  }
  return 'review';
};

export interface IssueRow {
  author: string;
  labels: string[];
  number: number;
  pullRequest: null | number;
  state: 'closed' | 'open';
  title: string;
}

export interface AgentRow {
  description: string;
  developer: string;
  finished: null | {
    display: number;
    log: number;
    status: 'completed' | 'failed' | 'stopped';
    wallSeconds: number;
  };
  from: null | Place;
  /**
   * The write the gate is holding. `tool` is the call that was stopped, so the stream can show it
   * waiting.
   */
  gate: null | { file: string; read: number; tool: string; total: number };
  id: string;
  issue: null | number;
  kind: AgentKind;
  launchedDisplay: number;
  launchedLog: number;
  model: string;
  movedDisplay: number;
  progress: null | { state: string; step: number; steps: number };
  pullRequest: null | number;
  said: { display: number; text: string }[];
  slot: number;
  spokeDisplay: number;
  station: Station;
  stepNames: Record<number, string>;
  target: string;
  tool: string;
  toolCalls: number;
  tools: { display: number; target: string; tool: string }[];
  type: string;
}

export type AgentKind = 'implementer' | 'resolver' | 'reviewer' | 'writer';

export const agentKindOf = (type: string): AgentKind =>
  type === 'planned-code-writer'
    ? 'implementer'
    : /review|refute|refuter|triage|triager|judge|audit/.test(type)
      ? 'reviewer'
      : type.includes('resolv')
        ? 'resolver'
        : 'writer';

const HomeStation: Record<AgentKind, Station> = {
  implementer: 'implement',
  resolver: 'rebase',
  reviewer: 'review',
  writer: 'fix',
};

export interface Place {
  slot: number;
  station: Station;
}

export interface WorkToken {
  from: null | Place;
  key: string;
  kind: 'issue' | 'pr';
  movedDisplay: number;
  number: number;
  slot: number;
  station: Station;
}

export interface DeveloperRow {
  login: string;
  name: string;
  prompts: number;
}

export interface Tween {
  from: number;
  start: number;
  to: number;
}

export const TweenSeconds = 0.6;

export const tweenAt = (tween: Tween, display: number): number => {
  const k = Math.min(1, Math.max(0, (display - tween.start) / TweenSeconds));
  return tween.from + (tween.to - tween.from) * k;
};

const retarget = (tween: Tween, to: number, display: number): Tween =>
  to === tween.to ? tween : { from: tweenAt(tween, display), start: display, to };

export type MetricName = 'hooksFired' | 'rulesRead' | 'tokens' | 'toolCalls';

export const MetricNames: readonly MetricName[] = [
  'rulesRead',
  'tokens',
  'toolCalls',
  'hooksFired',
];

export type SystemKind =
  | 'check'
  | 'code'
  | 'conflict'
  | 'fix'
  | 'gate'
  | 'guard'
  | 'merge'
  | 'rebase'
  | 'review'
  | 'unattended';

export type SystemState = 'active' | 'bad' | 'good' | 'info' | 'warn';

export interface SystemEntry {
  agentId: null | string;
  changedDisplay: number;
  check?: CheckName;
  detail?: string;
  file?: string;
  id: number;
  key: string;
  kind: SystemKind;
  pullRequest: null | number;
  related?: number[];
  rules?: { id: string; readDisplay: null | number; title: string }[];
  startedDisplay: number;
  startedLog: number;
  state: SystemState;
  tag?: 'answered' | 'declined';
  text: string;
}

export interface Caption {
  display: number;
  news?: boolean;
  text: string;
  tone: CaptionTone;
}

export interface SystemStats {
  checks: number;
  checksFailed: number;
  holds: number;
  refusals: number;
  repairs: number;
  rulesTicked: number;
  unattended: number;
}

export interface GuardRow {
  advise: number;
  deny: number;
  hold: number;
  hook: string;
  last: string;
  lastDisplay: number;
}

export interface Prompt {
  author: string;
  display: number;
  text: string;
}

/**
 * One point of the run's cumulative counts, kept for the sparklines.
 */
export interface Sample {
  log: number;
  rulesRead: number;
  tokens: number;
}

export interface RunInfo {
  agentCap: number;
  label: RunLabel;
  product: string;
  repo: null | string;
  runDate: string;
  scenario: string;
  session: string;
  teammate: string;
  you: string;
}

export interface BoardState {
  /**
   * What the CI, Reviews, Agents and Log tabs draw, and the toasts and tab badges.
   */
  activity: Activity;
  agentMetrics: Record<string, Record<MetricName, number>>;
  agents: AgentRow[];
  agentsLaunched: number;
  autoCaption: Caption | null;
  blocked: string[];
  caption: Caption | null;
  ciFixed: number;
  concurrency: { log: number; running: number }[];
  conflictsResolved: number;
  decisions: { chosen: string; log: number; question: string }[];
  developers: DeveloperRow[];
  feed: FeedEntry[];
  findings: Record<Severity, number>;
  finished: boolean;
  forcePushes: number;
  gatesSeen: boolean;
  guards: Record<string, GuardRow>;
  humanInputs: number;
  issues: Record<number, IssueRow>;
  lastEventLog: number;
  lastMergeDisplay: null | number;
  mergedCount: number;
  metrics: Record<MetricName, Tween>;
  metricsSeen: boolean;
  /**
   * The last pause point the run reached, at the display second it was reached.
   */
  pausePoint: null | { display: number; pr: null | number; reason: string };
  peakAgents: number;
  prompts: Prompt[];
  pullRequests: Record<number, PullRequestRow>;
  pushes: number;
  reviews: { approve: number; changes: number; comment: number };
  run: null | RunInfo;
  samples: Sample[];
  /**
   * Each developer's work told as plain-English steps, for the story panel.
   */
  story: Story;
  summaryDisplay: null | number;
  system: SystemEntry[];
  systemSeq: number;
  systemStats: SystemStats;
  threads: { declined: number; fixed: number };
  tokens: number;
  /**
   * Each developer's work as a tree of sessions, agents, skills and steps, for the work tree panel.
   */
  tree: WorkTree;
  work: Record<string, WorkToken>;
}

export const initialState = (): BoardState => ({
  activity: initialActivity(),
  agentMetrics: {},
  agents: [],
  agentsLaunched: 0,
  autoCaption: null,
  blocked: [],
  caption: null,
  ciFixed: 0,
  concurrency: [],
  conflictsResolved: 0,
  decisions: [],
  developers: [],
  feed: [],
  findings: { high: 0, low: 0, medium: 0 },
  finished: false,
  forcePushes: 0,
  gatesSeen: false,
  guards: {},
  humanInputs: 0,
  issues: {},
  lastEventLog: 0,
  lastMergeDisplay: null,
  mergedCount: 0,
  metrics: {
    hooksFired: { from: 0, start: 0, to: 0 },
    rulesRead: { from: 0, start: 0, to: 0 },
    tokens: { from: 0, start: 0, to: 0 },
    toolCalls: { from: 0, start: 0, to: 0 },
  },
  metricsSeen: false,
  pausePoint: null,
  peakAgents: 0,
  prompts: [],
  pullRequests: {},
  pushes: 0,
  reviews: { approve: 0, changes: 0, comment: 0 },
  run: null,
  samples: [],
  story: initialStory(),
  summaryDisplay: null,
  system: [],
  systemSeq: 0,
  systemStats: {
    checks: 0,
    checksFailed: 0,
    holds: 0,
    refusals: 0,
    repairs: 0,
    rulesTicked: 0,
    unattended: 0,
  },
  threads: { declined: 0, fixed: 0 },
  tokens: 0,
  tree: initialTree(),
  work: {},
});

const FeedLimit = 40;
const SystemLimit = 90;
const SaidLimit = 12;
const ToolLimit = 6;

const actorOf = (state: BoardState, login: string): Tone =>
  state.run !== null && login === state.run.you ? 'you' : 'teammate';

const pr = (number: number): Part => ({ text: `#${number}`, tone: 'accent' });
const t = (text: string, tone: Tone = 'text'): Part => ({ text, tone });

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const withFeed = (state: BoardState, log: number, parts: Part[]): BoardState => ({
  ...state,
  feed: [{ log, parts }, ...state.feed].slice(0, FeedLimit),
});

type NewEntry = Omit<SystemEntry, 'agentId' | 'changedDisplay' | 'id' | 'key' | 'pullRequest'> &
  Partial<Pick<SystemEntry, 'agentId' | 'key' | 'pullRequest'>>;

const pushSystem = (state: BoardState, entry: NewEntry): BoardState => {
  const id = state.systemSeq + 1;
  const full: SystemEntry = {
    agentId: null,
    key: `${entry.kind}:${id}`,
    pullRequest: null,
    ...entry,
    changedDisplay: entry.startedDisplay,
    id,
  };
  return { ...state, system: [full, ...state.system].slice(0, SystemLimit), systemSeq: id };
};

const changeSystem = (
  state: BoardState,
  key: string,
  display: number,
  change: (entry: SystemEntry) => Partial<SystemEntry>,
  touch = true,
): BoardState | null => {
  const index = state.system.findIndex(entry => entry.key === key && entry.state === 'active');
  if (index < 0) {
    return null;
  }
  const system = state.system.slice();
  const entry = system.at(index);
  if (entry === undefined) {
    return null;
  }
  system[index] = {
    ...entry,
    ...change(entry),
    changedDisplay: touch ? display : entry.changedDisplay,
  };
  return { ...state, system };
};

const FindingToolName: Record<FindingTool, string> = {
  cspell: 'CSpell',
  eslint: 'ESLint',
  jsdoc: 'The JSDoc check',
  prettier: 'Prettier',
  rules: 'The rule check',
  tests: 'A test',
  typescript: 'TypeScript',
  validators: 'The documentation check',
};

const FindingWhere: Record<CodeStage, string> = {
  'after-write': 'right after the write',
  ci: 'in CI',
  commit: 'at the commit hook',
  push: 'on the push',
  stop: 'at stop',
  'write-gate': 'at the write gate',
};

const withStat = (state: BoardState, name: keyof SystemStats, by = 1): BoardState => ({
  ...state,
  systemStats: { ...state.systemStats, [name]: state.systemStats[name] + by },
});

/**
 * Writes a caption the fold writes itself. Only news (a merge, a red or green run, a refusal, a
 * collision) may cut in on a scripted one.
 */
const auto = (
  state: BoardState,
  display: number,
  text: string,
  tone: CaptionTone,
  news = true,
): BoardState => ({
  ...state,
  autoCaption: { display, news, text, tone },
});

const developerName = (state: BoardState, login: string): string =>
  state.run !== null && login === state.run.you
    ? 'You'
    : state.run !== null && login === state.run.teammate
      ? 'Teammate'
      : login;

const ensureDeveloper = (state: BoardState, login: string): BoardState =>
  login === '' || state.developers.some(developer => developer.login === login)
    ? state
    : {
        ...state,
        developers: [...state.developers, { login, name: developerName(state, login), prompts: 0 }],
      };

const freeSlot = (taken: number[]): number => {
  const set = new Set(taken);
  let slot = 0;
  while (set.has(slot)) {
    slot += 1;
  }
  return slot;
};

const placeWork = (
  state: BoardState,
  key: string,
  kind: 'issue' | 'pr',
  number: number,
  station: Station,
  display: number,
  origin?: null | Place,
): BoardState => {
  const previous = lookup(state.work, key);
  const left = previous === undefined ? null : { slot: previous.slot, station: previous.station };
  if (left?.station === station) {
    return state;
  }
  const others = Object.values(state.work).filter(
    token => token.key !== key && token.station === station,
  );
  const slot = station === 'merged' ? state.mergedCount : freeSlot(others.map(token => token.slot));
  const token: WorkToken = {
    from: origin === undefined ? left : origin,
    key,
    kind,
    movedDisplay: display,
    number,
    slot,
    station,
  };
  return {
    ...state,
    mergedCount: state.mergedCount + (station === 'merged' ? 1 : 0),
    work: { ...state.work, [key]: token },
  };
};

const removeWork = (state: BoardState, key: string): BoardState => {
  if (!(key in state.work)) {
    return state;
  }
  const work = { ...state.work };
  delete work[key];
  return { ...state, work };
};

const runningCount = (agents: AgentRow[]): number =>
  agents.filter(agent => agent.finished === null).length;

const withConcurrency = (state: BoardState, log: number): BoardState => {
  const running = runningCount(state.agents);
  return {
    ...state,
    concurrency: [...state.concurrency, { log, running }],
    peakAgents: Math.max(state.peakAgents, running),
  };
};

const openConflictFiles = (rows: Record<number, PullRequestRow>): Set<string> =>
  new Set(
    Object.values(rows)
      .filter(row => !row.merged && row.conflict !== '')
      .map(row => row.conflict),
  );

const describeAgentTarget = (agent: {
  issue: null | number;
  pullRequest: null | number;
}): string =>
  agent.pullRequest === null
    ? agent.issue === null
      ? ''
      : `issue #${agent.issue}`
    : `#${agent.pullRequest}`;

const applyPullRequestState = (
  state: BoardState,
  event: Extract<RunEvent, { kind: 'pr.state' }>,
  log: number,
  display: number,
): BoardState => {
  const previous = lookup(state.pullRequests, event.pullRequest);
  const row: PullRequestRow = {
    activeOp: previous?.activeOp ?? null,
    author: event.author,
    base: event.base,
    baseChangedDisplay: previous?.baseChangedDisplay ?? null,
    behindBase: event.behindBase,
    checks: event.checks,
    children: event.children,
    ciFailedDisplay:
      event.checks === 'failing' && previous?.checks !== 'failing'
        ? display
        : (previous?.ciFailedDisplay ?? null),
    ciReason: previous?.ciReason ?? '',
    ciRed: event.checks === 'failing' || (previous?.ciRed === true && event.checks !== 'passing'),
    conflict: event.conflict,
    conflictDisplay: previous?.conflictDisplay ?? null,
    head: event.head,
    isDraft: event.isDraft,
    isOwn: event.isOwn,
    issue: event.issue,
    lane: previous?.lane ?? 'review',
    laneFrom: previous?.laneFrom ?? null,
    laneMovedDisplay: previous?.laneMovedDisplay ?? display,
    leftOpen: event.leftOpen,
    merged: event.merged,
    mergedDisplay: previous?.mergedDisplay ?? null,
    mergedLog: previous?.mergedLog ?? null,
    number: event.pullRequest,
    openedDisplay: previous?.openedDisplay ?? display,
    pendingLane: previous?.pendingLane ?? null,
    pendingSince: previous?.pendingSince ?? display,
    progress: previous?.progress ?? 0,
    queuePosition: previous?.queuePosition ?? null,
    review: event.review,
    stages: previous?.stages ?? {},
    step: previous?.step ?? '',
    text: previous?.text ?? '',
    title: event.title,
    unresolvedThreads: event.unresolvedThreads,
  };
  if (previous === undefined) {
    row.lane = laneOf(row);
  }
  if (previous === undefined) {
    row.stages = {
      open: { actor: event.isOwn ? 'you' : 'teammate', display, progress: 4, status: 'done' },
    };
  }
  if (previous !== undefined && previous.base !== event.base) {
    row.baseChangedDisplay = display;
  }
  if (event.conflict !== '' && previous?.conflict !== event.conflict) {
    row.conflictDisplay = display;
  }
  if (event.merged && previous?.merged !== true) {
    row.mergedDisplay = display;
    row.mergedLog = log;
    row.activeOp = null;
    row.stages = { ...row.stages, land: { actor: 'agent', display, progress: 4, status: 'done' } };
  }

  let next: BoardState = ensureDeveloper(
    { ...state, pullRequests: { ...state.pullRequests, [row.number]: row } },
    event.author,
  );
  const author = actorOf(state, event.author);

  const key = `p${row.number}`;
  const token = lookup(state.work, key);
  let station: null | Station = null;
  if (token === undefined) {
    station = event.merged
      ? 'merged'
      : event.isDraft
        ? 'draft'
        : event.checks === 'failing'
          ? 'ci'
          : 'review';
  } else if (event.merged && previous?.merged !== true) {
    station = 'merged';
  } else if (event.checks === 'failing' && previous?.checks !== 'failing') {
    station = 'ci';
  } else if (previous?.isDraft === true && !event.isDraft && token.station === 'draft') {
    station = 'review';
  }
  if (station !== null) {
    const issueKey = event.issue === null ? '' : `i${event.issue}`;
    const issueToken = lookup(next.work, issueKey);
    next = removeWork(next, issueKey);
    next = placeWork(
      next,
      key,
      'pr',
      row.number,
      station,
      display,
      token === undefined
        ? issueToken === undefined
          ? null
          : { slot: issueToken.slot, station: issueToken.station }
        : undefined,
    );
  }

  if (previous === undefined) {
    next = withFeed(next, log, [
      t(event.isOwn ? 'you' : 'teammate', author),
      t(event.isDraft ? ' opened draft ' : ' opened '),
      pr(row.number),
      t(` ${event.title}`, 'muted'),
    ]);
  } else {
    if (previous.isDraft && !event.isDraft) {
      next = withFeed(next, log, [pr(row.number), t(' marked ready for review', 'good')]);
    }
    if (previous.checks !== event.checks && event.checks === 'failing') {
      next = withFeed(next, log, [t('CI failed', 'bad'), t(' on '), pr(row.number)]);
      next = auto(next, display, 'The automatic tests failed on a change', 'bad');
    }
    if (previous.ciRed && event.checks === 'passing') {
      next = { ...next, ciFixed: next.ciFixed + 1 };
      next = withFeed(next, log, [
        t('CI green', 'good'),
        t(' on '),
        pr(row.number),
        t(' after the fix'),
      ]);
      next = auto(next, display, 'An agent fixed the failing tests, and they pass again', 'good');
    } else if (previous.checks !== event.checks && event.checks === 'passing') {
      next = withFeed(next, log, [t('CI green', 'good'), t(' on '), pr(row.number)]);
    }
    if (event.conflict !== '' && previous.conflict !== event.conflict) {
      next = withFeed(next, log, [
        t('conflict', 'warn'),
        t(` in ${baseName(event.conflict)} on `),
        pr(row.number),
      ]);
      const conflictKey = `conflict:${event.conflict}`;
      const joined = changeSystem(next, conflictKey, display, entry => {
        const related = [...(entry.related ?? []), row.number];
        return {
          related,
          text: `Two changes edit the same lines of ${baseName(event.conflict)}: ${related
            .map(n => `#${n}`)
            .join(' and ')}`,
        };
      });
      next =
        joined ??
        pushSystem(next, {
          file: event.conflict,
          key: conflictKey,
          kind: 'conflict',
          pullRequest: row.number,
          related: [row.number],
          startedDisplay: display,
          startedLog: log,
          state: 'active',
          text: `#${row.number} collides with another change in ${baseName(event.conflict)}`,
        });
      next = auto(next, display, 'Two changes touched the same code', 'warn');
    }
    if ((event.behindBase ?? 0) > 0 && previous.behindBase !== event.behindBase) {
      next = withFeed(next, log, [
        pr(row.number),
        t(` behind ${event.base} by ${event.behindBase}`, 'warn'),
      ]);
      next = pushSystem(next, {
        kind: 'rebase',
        pullRequest: row.number,
        startedDisplay: display,
        startedLog: log,
        state: 'warn',
        text: `Fell ${plural(event.behindBase ?? 0, 'change')} behind ${
          event.base === 'main' ? 'the main line' : event.base
        }`,
      });
    }
    if (previous.base !== event.base) {
      next = withFeed(next, log, [
        pr(row.number),
        t(' re-parented onto ', 'accent'),
        t(event.base, 'text'),
      ]);
      next = pushSystem(next, {
        kind: 'rebase',
        pullRequest: row.number,
        startedDisplay: display,
        startedLog: log,
        state: 'info',
        text: `Re-attached itself to ${event.base === 'main' ? 'the main line' : event.base}`,
      });
    }
    if (event.merged && !previous.merged) {
      next = {
        ...next,
        lastMergeDisplay: display,
      };
      next = withFeed(next, log, [
        t('MERGED ', 'good'),
        pr(row.number),
        t(` ${event.title}`, 'muted'),
      ]);
      next = pushSystem(next, {
        kind: 'merge',
        pullRequest: row.number,
        startedDisplay: display,
        startedLog: log,
        state: 'good',
        text: `Shipped: ${event.title}`,
      });
      next = auto(next, display, `Shipped: ${event.title}`, 'good');
    }
  }

  const before = openConflictFiles(state.pullRequests);
  const after = openConflictFiles(next.pullRequests);
  const resolved = [...before].filter(file => !after.has(file));
  if (resolved.length > 0) {
    next = { ...next, conflictsResolved: next.conflictsResolved + resolved.length };
    next = withFeed(next, log, [t('conflict resolved', 'good'), t(' on '), pr(row.number)]);
    for (const file of resolved) {
      next =
        changeSystem(next, `conflict:${file}`, display, () => ({
          state: 'good',
          text: `Untangled: ${baseName(file)} now carries both changes`,
        })) ?? next;
    }
  }
  return next;
};

const applyIssueState = (
  state: BoardState,
  event: Extract<RunEvent, { kind: 'issue.state' }>,
  log: number,
  display: number,
): BoardState => {
  const previous = lookup(state.issues, event.issue);
  const row: IssueRow = {
    author: event.author,
    labels: event.labels,
    number: event.issue,
    pullRequest: event.pullRequest,
    state: event.state,
    title: event.title,
  };
  let next: BoardState = ensureDeveloper(
    { ...state, issues: { ...state.issues, [row.number]: row } },
    event.author,
  );
  const key = `i${event.issue}`;
  const hasPullRequest =
    event.pullRequest !== null ||
    Object.values(state.pullRequests).some(other => other.issue === event.issue);
  if (event.state === 'closed' || hasPullRequest) {
    next = removeWork(next, key);
  } else if (lookup(next.work, key) === undefined) {
    next = placeWork(next, key, 'issue', event.issue, 'issues', display);
  }
  if (previous?.pullRequest === null && event.pullRequest !== null) {
    next = withFeed(next, log, [
      t(`issue #${event.issue}`, 'accent'),
      t(' linked to '),
      pr(event.pullRequest),
    ]);
  }
  switch (event.state) {
    case 'closed':
      switch (previous?.state) {
        case 'closed':
        case undefined:
          break;
        case 'open':
          next = withFeed(next, log, [t(`issue #${event.issue}`, 'accent'), t(' closed', 'good')]);
          break;
      }
      break;
    case 'open':
      break;
  }
  return next;
};

const updateAgent = (
  state: BoardState,
  id: string,
  change: (agent: AgentRow) => AgentRow,
): BoardState => ({
  ...state,
  agents: state.agents.map(agent => (agent.id === id ? change(agent) : agent)),
});

const placeAgent = (
  state: BoardState,
  id: string,
  station: Station,
  display: number,
): BoardState => {
  const agent = state.agents.find(row => row.id === id);
  if (agent === undefined || agent.station === station) {
    return state;
  }
  const taken = state.agents
    .filter(
      other =>
        other.id !== id &&
        other.station === station &&
        (other.finished === null || display - other.finished.display < 1.5),
    )
    .map(other => other.slot);
  const fresh = agent.from === null && display - agent.launchedDisplay < 0.12;
  return updateAgent(state, id, row => ({
    ...row,
    from: fresh ? null : { slot: row.slot, station: row.station },
    movedDisplay: fresh ? row.launchedDisplay : display,
    slot: freeSlot(taken),
    station,
  }));
};

const derivedMetrics = (state: BoardState, display: number): BoardState => {
  if (state.metricsSeen) {
    return state;
  }
  const perAgent = Object.values(state.agentMetrics);
  const sum = (name: MetricName, fallback: number): number =>
    perAgent.length > 0 ? perAgent.reduce((total, row) => total + row[name], 0) : fallback;
  const guards = Object.values(state.guards).reduce(
    (total, row) => total + row.deny + row.hold + row.advise,
    0,
  );
  const targets: Record<MetricName, number> = {
    hooksFired: sum('hooksFired', guards),
    rulesRead: sum('rulesRead', state.systemStats.rulesTicked),
    tokens: sum('tokens', state.tokens),
    toolCalls: sum(
      'toolCalls',
      state.agents.reduce((total, agent) => total + agent.toolCalls, 0),
    ),
  };
  let changed = false;
  const metrics = { ...state.metrics };
  for (const name of MetricNames) {
    const moved = retarget(metrics[name], targets[name], display);
    if (moved !== metrics[name]) {
      changed = true;
    }
    metrics[name] = moved;
  }
  return changed ? { ...state, metrics } : state;
};

const withPullRequest = (
  state: BoardState,
  number: number,
  patch: Partial<PullRequestRow>,
): BoardState => {
  const row = lookup(state.pullRequests, number);
  return row === undefined
    ? state
    : { ...state, pullRequests: { ...state.pullRequests, [number]: { ...row, ...patch } } };
};

/**
 * Defines the seconds a card's new lane must hold before the card moves. A pull request often
 * passes through a lane for a fraction of a second (a push turns the checks pending, then they
 * pass), and a card that slides out and straight back reads as a flicker rather than progress.
 */
export const LaneDwellSeconds = 0.8;

/**
 * Returns the row as the board shows it at `display`: a pending lane that has held long enough has
 * started its slide.
 */
export const shownRow = (row: PullRequestRow, display: number): PullRequestRow =>
  row.pendingLane !== null && display >= row.pendingSince + LaneDwellSeconds
    ? {
        ...row,
        lane: row.pendingLane,
        laneFrom: row.lane,
        laneMovedDisplay: row.pendingSince + LaneDwellSeconds,
        pendingLane: null,
      }
    : row;

/**
 * Settles each card's lane against its state: a move waits out the dwell, and a merge moves at
 * once.
 */
const withLanes = (state: BoardState, display: number): BoardState => {
  let rows: null | Record<number, PullRequestRow> = null;
  for (const current of Object.values(state.pullRequests)) {
    const row = shownRow(current, display);
    const lane = laneOf(row);
    let next = row;
    if (lane === row.lane) {
      next = row.pendingLane === null ? row : { ...row, pendingLane: null };
    } else if (lane === 'merged') {
      next = { ...row, lane, laneFrom: row.lane, laneMovedDisplay: display, pendingLane: null };
    } else if (lane !== row.pendingLane) {
      next = { ...row, pendingLane: lane, pendingSince: display };
    }
    if (next === current) {
      continue;
    }
    rows ??= { ...state.pullRequests };
    rows[current.number] = next;
  }
  return rows === null ? state : { ...state, pullRequests: rows };
};

const withSample = (state: BoardState, log: number): BoardState => {
  const tokens = state.metrics.tokens.to;
  const rulesRead = state.metrics.rulesRead.to;
  const last = state.samples.at(-1);
  if (last?.tokens === tokens && last.rulesRead === rulesRead) {
    return state;
  }
  return { ...state, samples: [...state.samples, { log, rulesRead, tokens }] };
};

/**
 * Folds the tabs' activity, and lets a toast's news take the overview's caption.
 */
const withActivity = (
  before: BoardState,
  after: BoardState,
  event: RunEvent,
  log: number,
  display: number,
): BoardState => {
  const folded = reduceActivity(before, after, event, log, display);
  const activity = {
    ...folded,
    guardrails: reduceGuardrails(folded.guardrails, event, display, {
      changeOf: agentId => changeOwnerOf(after.tree, agentId),
      developerOf: agentId => lookup(after.tree.nodes, agentId)?.developer ?? null,
      raised: 'id' in event ? lookup(folded.findings, event.id ?? '') : undefined,
    }),
  };
  const raised =
    activity.toasts.length > 0 &&
    activity.toasts[activity.toasts.length - 1] !==
      after.activity.toasts[after.activity.toasts.length - 1]
      ? activity.toasts[activity.toasts.length - 1]
      : undefined;
  const next = { ...after, activity };
  if (raised === undefined) {
    return next;
  }
  const text =
    raised.pullRequest === null
      ? `${raised.title}: ${raised.text}`
      : `${raised.title}: ${raised.text}`;
  return auto(
    next,
    display,
    text,
    raised.tone === 'good' ? 'good' : raised.tone === 'warn' ? 'warn' : 'bad',
  );
};

/**
 * Defines what a conflict value must look like to be a file: one word with an extension or a
 * folder in it.
 */
const ConflictFile = /^[^\s]*[./][^\s]*$/;

/**
 * Returns an event as the board reads it: a conflict names the file both changes edit, and any
 * other value is a status the board cannot show, so it counts as no conflict rather than a toast
 * about a file that does not exist.
 */
const readable = (raw: RunEvent): RunEvent => {
  const event = withWords(raw, singularCounts) as RunEvent;
  return event.kind === 'pr.state' && event.conflict !== '' && !ConflictFile.test(event.conflict)
    ? { ...event, conflict: '' }
    : event;
};

/**
 * Returns a value with every string in it read through `read`.
 */
const withWords = (value: unknown, read: (text: string) => string): unknown =>
  typeof value === 'string'
    ? read(value)
    : Array.isArray(value)
      ? value.map(item => withWords(item, read))
      : value !== null && typeof value === 'object'
        ? Object.fromEntries(
            Object.entries(value).map(([key, item]) => [key, withWords(item, read)]),
          )
        : value;

/**
 * Returns an event with no folder of this machine in any of its words, which is how a run takes it
 * in, so no view of the run can show one.
 */
export const withoutMachineIn = (event: RunEvent): RunEvent =>
  withWords(event, withoutMachine) as RunEvent;

export const reduce = (
  state: BoardState,
  raw: RunEvent,
  log: number,
  display: number,
): BoardState =>
  completed(state, readable(raw)).reduce((board, event) => fold(board, event, log, display), state);

const fold = (state: BoardState, event: RunEvent, log: number, display: number): BoardState => {
  const after = withActivity(state, reduceStatic(state, event, log, display), event, log, display);
  return {
    ...after,
    story: reduceStory(state.story, event, display),
    tree: reduceTree(state.tree, event, log, display),
  };
};

const reduceStatic = (
  state: BoardState,
  event: RunEvent,
  log: number,
  display: number,
): BoardState =>
  withSample(
    withLanes(
      derivedMetrics(reduceEvent({ ...state, lastEventLog: log }, event, log, display), display),
      display,
    ),
    log,
  );

export const foldEntries = (
  entries: readonly { displayAt: number; event: RunEvent; logAt: number }[],
  count: number,
  from: BoardState = initialState(),
  start = 0,
): BoardState => {
  let state = from;
  for (let index = start; index < count; index += 1) {
    const entry = entries.at(index);
    if (entry === undefined) {
      break;
    }
    state = reduce(state, entry.event, entry.logAt, entry.displayAt);
  }
  return state;
};

const StageStation: Partial<Record<Stage, Station>> = {
  address: 'fix',
  ci: 'ci',
  rebase: 'rebase',
  review: 'review',
};

const CheckLabel: Record<CheckName, string> = {
  ci: 'Full test run',
  format: 'Formatting',
  lint: 'Lint',
  rules: 'Rule check',
  spelling: 'Spelling',
  tests: 'Tests',
  types: 'Type check',
};

export const checkLabel = (check: CheckName): string => CheckLabel[check];

const checkText = (
  check: CheckName,
  state: 'failed' | 'passed' | 'started',
  detail: string | undefined,
): string => {
  const label = CheckLabel[check];
  if (state === 'started') {
    return `${label} running${detail === undefined ? '' : `: ${detail}`}`;
  }
  if (state === 'passed') {
    return `${label} passed${detail === undefined ? '' : `: ${detail}`}`;
  }
  if (detail === undefined) {
    return `${label} failed`;
  }
  return check === 'ci' ? `${label} failed: ${detail}` : `${label} found ${detail}`;
};

const reduceEvent = (
  state: BoardState,
  event: RunEvent,
  log: number,
  display: number,
): BoardState => {
  switch (event.kind) {
    case 'agent.activity':
      return updateAgent(state, event.agentId, agent => ({
        ...agent,
        target: event.target,
        tool: event.tool,
        toolCalls: agent.toolCalls + 1,
        tools: [{ display, target: event.target, tool: event.tool }, ...agent.tools].slice(
          0,
          ToolLimit,
        ),
      }));
    case 'agent.finished': {
      const next = updateAgent(state, event.agentId, row => ({
        ...row,
        finished: { display, log, status: event.status, wallSeconds: event.wallSeconds },
        gate: null,
      }));
      return withConcurrency({ ...next, tokens: next.tokens + (event.tokensRead ?? 0) }, log);
    }
    case 'agent.launched': {
      const kind = agentKindOf(event.agentType);
      const developer = event.developer ?? state.run?.you ?? '';
      const station = HomeStation[kind];
      const taken = state.agents
        .filter(
          other =>
            other.station === station &&
            (other.finished === null || display - other.finished.display < 1.5),
        )
        .map(other => other.slot);
      const agent: AgentRow = {
        description: event.description,
        developer,
        finished: null,
        from: null,
        gate: null,
        id: event.agentId,
        issue: event.issue,
        kind,
        launchedDisplay: display,
        launchedLog: log,
        model: event.model,
        movedDisplay: display,
        progress: null,
        pullRequest: event.pullRequest,
        said: [],
        slot: freeSlot(taken),
        spokeDisplay: display,
        station,
        stepNames: {},
        target: event.description,
        tool: '',
        toolCalls: 0,
        tools: [],
        type: event.agentType,
      };
      let next: BoardState = ensureDeveloper(
        {
          ...state,
          agents: [...state.agents, agent],
          agentsLaunched: state.agentsLaunched + 1,
        },
        developer,
      );
      if (
        event.issue !== null &&
        kind === 'implementer' &&
        lookup(next.work, `i${event.issue}`) !== undefined
      ) {
        next = placeWork(next, `i${event.issue}`, 'issue', event.issue, 'implement', display);
      }
      return withConcurrency(
        withFeed(next, log, [
          t(event.agentType, 'agent'),
          t(' launched on '),
          t(describeAgentTarget(event), 'accent'),
        ]),
        log,
      );
    }
    case 'agent.moved': {
      let next = placeAgent(state, event.agentId, event.station, display);
      if (
        event.issue !== null &&
        event.station === 'implement' &&
        lookup(next.work, `i${event.issue}`) !== undefined
      ) {
        next = placeWork(next, `i${event.issue}`, 'issue', event.issue, 'implement', display);
      }
      return next;
    }
    case 'agent.progress':
      return updateAgent(state, event.agentId, agent => ({
        ...agent,
        progress: { state: event.state, step: event.step, steps: event.steps },
        stepNames: { ...agent.stepNames, [event.step]: event.state },
      }));
    case 'agent.said':
      return updateAgent(state, event.agentId, agent => ({
        ...agent,
        said: [{ display, text: event.text }, ...agent.said].slice(0, SaidLimit),
        spokeDisplay: display,
      }));
    case 'caption':
      return { ...state, caption: { display, text: event.text, tone: event.tone } };
    case 'chat.answered':
    case 'chat.message':
    case 'chat.plan':
    case 'chat.prompt':
    case 'chat.question':
    case 'chat.tool':
    case 'chat.turn':
    case 'ci.job':
    case 'ci.run':
    case 'ci.step':
    case 'code.written':
    case 'commit.run':
    case 'developer.left':
    case 'gate.advised':
    case 'judge.run':
    case 'node.ended':
    case 'node.rules':
    case 'node.started':
    case 'node.state':
    case 'node.step':
    case 'owed.changed':
    case 'prose.deferred':
    case 'stop.run':
      return state;
    case 'check.run': {
      const key = `check:${event.agentId ?? ''}:${event.pullRequest ?? ''}:${event.check}`;
      const agent =
        event.agentId === null ? undefined : state.agents.find(row => row.id === event.agentId);
      const pullRequest = event.pullRequest ?? agent?.pullRequest ?? null;
      const text = checkText(event.check, event.state, event.detail);
      if (event.state === 'started') {
        return pushSystem(withStat(state, 'checks'), {
          agentId: event.agentId,
          check: event.check,
          key,
          kind: 'check',
          pullRequest,
          startedDisplay: display,
          startedLog: log,
          state: 'active',
          text,
        });
      }
      const outcome: SystemState = event.state === 'passed' ? 'good' : 'bad';
      let counted = event.state === 'failed' ? withStat(state, 'checksFailed') : state;
      if (
        event.state === 'failed' &&
        pullRequest !== null &&
        lookup(counted.pullRequests, pullRequest) !== undefined
      ) {
        counted = withPullRequest(counted, pullRequest, { ciReason: event.detail ?? text });
      }
      return (
        changeSystem(counted, key, display, () => ({
          detail: event.detail,
          state: outcome,
          text,
        })) ??
        pushSystem(withStat(counted, 'checks'), {
          agentId: event.agentId,
          check: event.check,
          detail: event.detail,
          key,
          kind: 'check',
          pullRequest,
          startedDisplay: display,
          startedLog: log,
          state: outcome,
          text,
        })
      );
    }
    case 'decision':
      return withFeed(
        pushSystem(
          withStat(
            {
              ...state,
              decisions: [
                ...state.decisions,
                { chosen: event.chosen, log, question: event.question },
              ],
            },
            'unattended',
          ),
          {
            kind: 'unattended',
            startedDisplay: display,
            startedLog: log,
            state: 'info',
            text: `Answered its own question: ${event.chosen}`,
          },
        ),
        log,
        [
          t('autopilot', 'agent'),
          t(` chose "${event.chosen}"`),
          t(` for ${event.question}`, 'muted'),
        ],
      );
    case 'developer.joined':
      return state.developers.some(developer => developer.login === event.developer)
        ? state
        : {
            ...state,
            developers: [
              ...state.developers,
              { login: event.developer, name: event.name, prompts: 0 },
            ],
          };
    case 'finding.dismissed':
      return (
        changeSystem(state, `finding:${event.id}`, display, ({ text }) => ({
          state: 'good',
          text: `${text}. Dismissed`,
        })) ?? state
      );
    case 'finding.fixed': {
      const changed = changeSystem(state, `finding:${event.id}`, display, entry => ({
        state: 'good',
        text: (entry.detail ?? entry.text).endsWith('; ')
          ? `${entry.detail}${
              event.by === 'autofix'
                ? 'autofixed'
                : event.by === 'formatter'
                  ? 'formatted'
                  : 'the agent fixed it'
            }`
          : (entry.detail ?? entry.text),
      }));
      return changed === null ? state : withStat(changed, 'repairs');
    }
    case 'finding.raised': {
      const agent =
        event.agentId === null ? undefined : state.agents.find(row => row.id === event.agentId);
      const file = baseName(event.file);
      const tool = FindingToolName[event.tool];
      const where = FindingWhere[event.stage];
      const fixedText =
        event.stage === 'after-write'
          ? `Prettier reformatted ${file} right after the write`
          : event.stage === 'commit'
            ? `The commit hook refused the commit: ${event.message}. Fixed and committed`
            : event.stage === 'ci'
              ? `CI caught what every local check missed in ${file}: ${
                  event.message
                }. The agent fixed it`
              : `${tool} ${where}: ${event.rule} in ${file}; `;
      const planted = event.injected === true ? '⚑ planted · ' : '';
      const raisedText =
        event.stage === 'commit'
          ? `The commit hook refused the commit: ${event.message}`
          : `${tool} ${where}: ${event.message} in ${file}:${event.line}`;
      return pushSystem(state, {
        agentId: event.agentId,
        detail: `${planted}${fixedText}`,
        file: event.file,
        key: `finding:${event.id}`,
        kind: 'code',
        pullRequest: agent?.pullRequest ?? null,
        startedDisplay: display,
        startedLog: log,
        state: 'active',
        text: `${planted}${raisedText}`,
      });
    }
    case 'fix.applied': {
      const agent =
        event.agentId === null ? undefined : state.agents.find(row => row.id === event.agentId);
      return pushSystem(withStat(state, 'repairs'), {
        agentId: event.agentId,
        kind: 'fix',
        pullRequest: event.pullRequest ?? agent?.pullRequest ?? null,
        startedDisplay: display,
        startedLog: log,
        state: 'good',
        text: event.what,
      });
    }
    case 'gate.held': {
      const agent = state.agents.find(row => row.id === event.agentId);
      let next = updateAgent(state, event.agentId, row => ({
        ...row,
        gate: {
          file: event.file,
          read: 0,
          tool:
            row.target === event.file && (row.tool === 'Edit' || row.tool === 'Write')
              ? row.tool
              : 'Write',
          total: event.rules.length,
        },
      }));
      next = {
        ...next,
        system: next.system.filter(
          entry =>
            !(
              entry.kind === 'guard' &&
              entry.state === 'warn' &&
              entry.agentId === event.agentId &&
              display - entry.startedDisplay < 0.4
            ),
        ),
      };
      next = pushSystem(withStat({ ...next, gatesSeen: true }, 'holds'), {
        agentId: event.agentId,
        file: event.file,
        key: `gate:${event.agentId}`,
        kind: 'gate',
        pullRequest: agent?.pullRequest ?? null,
        rules: event.rules.map(rule => ({ ...rule, readDisplay: null })),
        startedDisplay: display,
        startedLog: log,
        state: 'active',
        text: '',
      });
      return auto(
        next,
        display,
        'An agent stopped itself to read the team rules before writing',
        'warn',
        false,
      );
    }
    case 'gate.released': {
      const next = updateAgent(state, event.agentId, row => ({ ...row, gate: null }));
      return (
        changeSystem(next, `gate:${event.agentId}`, display, entry => ({
          rules: entry.rules?.map(rule =>
            rule.readDisplay === null ? { ...rule, readDisplay: display } : rule,
          ),
          state: 'good',
        })) ?? next
      );
    }
    case 'guard': {
      const previous = state.guards[event.hook] ?? {
        advise: 0,
        deny: 0,
        hold: 0,
        hook: event.hook,
        last: '',
        lastDisplay: display,
      };
      const row: GuardRow = {
        ...previous,
        [event.decision]: previous[event.decision] + 1,
        last: event.summary,
        lastDisplay: display,
      };
      let next: BoardState = { ...state, guards: { ...state.guards, [event.hook]: row } };
      const agent =
        event.agentId === null ? undefined : state.agents.find(entry => entry.id === event.agentId);
      const gateHold = event.decision === 'hold' && event.hook === 'write-scope' && state.gatesSeen;
      if (event.decision === 'deny' || (event.decision === 'hold' && !gateHold)) {
        next = pushSystem(event.decision === 'deny' ? withStat(next, 'refusals') : next, {
          agentId: event.agentId,
          kind: 'guard',
          pullRequest: agent?.pullRequest ?? null,
          startedDisplay: display,
          startedLog: log,
          state: event.decision === 'deny' ? 'bad' : 'warn',
          text:
            event.decision === 'deny'
              ? `Guardrail said no: ${event.summary.replace(/ refused$/, '')}`
              : `Guardrail held: ${event.summary}`,
        });
      }
      if (event.decision === 'deny') {
        next = auto(next, display, `A safety rule stopped an agent: ${event.summary}`, 'bad');
      }
      return withFeed(next, log, [
        t(`⊘ ${event.summary}`, event.decision === 'deny' ? 'bad' : 'warn'),
        t(` · ${event.hook}`, 'muted'),
      ]);
    }
    case 'human.input': {
      const known = ensureDeveloper(state, event.author);
      return withFeed(
        {
          ...known,
          developers: known.developers.map(developer =>
            developer.login === event.author
              ? { ...developer, prompts: developer.prompts + 1 }
              : developer,
          ),
          humanInputs: state.humanInputs + 1,
          prompts: [...known.prompts, { author: event.author, display, text: event.text }],
        },
        log,
        [t(event.author, actorOf(state, event.author)), t(` prompted: "${event.text}"`)],
      );
    }
    case 'issue.state':
      return applyIssueState(state, event, log, display);
    case 'ledger': {
      if (event.event === 'pushed') {
        const sha = typeof event.detail.sha === 'string' ? event.detail.sha : '';
        const force = event.detail.force === true;
        const by = typeof event.detail.by === 'string' ? event.detail.by : 'pr-writer';
        const target =
          typeof event.detail.pullRequest === 'number' ? event.detail.pullRequest : null;
        const next: BoardState = {
          ...state,
          forcePushes: state.forcePushes + (force ? 1 : 0),
          pushes: state.pushes + 1,
        };
        return withFeed(next, log, [
          t(by, by === state.run?.teammate ? 'teammate' : by === state.run?.you ? 'you' : 'agent'),
          t(force ? ' force-pushed (pinned) ' : ' pushed '),
          t(sha, 'accent'),
          ...(target === null ? [] : [t(' to '), pr(target)]),
        ]);
      }
      if (event.event === 'owned') {
        const numbers = Array.isArray(event.detail.pullRequests)
          ? (event.detail.pullRequests as number[])
          : [];
        return withFeed(state, log, [
          t('session owns ', 'muted'),
          t(numbers.map(n => `#${n}`).join(' '), 'accent'),
        ]);
      }
      return state;
    }
    case 'metrics': {
      const values: Record<MetricName, number> = {
        hooksFired: event.hooksFired,
        rulesRead: event.rulesRead,
        tokens: event.tokens,
        toolCalls: event.toolCalls,
      };
      if (event.agentId !== null) {
        return { ...state, agentMetrics: { ...state.agentMetrics, [event.agentId]: values } };
      }
      const metrics = { ...state.metrics };
      for (const name of MetricNames) {
        metrics[name] = retarget(metrics[name], values[name], display);
      }
      return { ...state, metrics, metricsSeen: true };
    }
    case 'pr.stage': {
      const row = lookup(state.pullRequests, event.pullRequest);
      if (row === undefined) {
        return state;
      }
      const updated: PullRequestRow = {
        ...row,
        activeOp:
          event.status === 'active'
            ? event.operation
            : row.activeOp === event.operation
              ? null
              : row.activeOp,
        progress: event.progress,
        queuePosition: event.queuePosition ?? row.queuePosition,
        stages: {
          ...row.stages,
          [event.operation]: {
            actor: event.actor,
            display,
            progress: event.progress,
            status: event.status,
          },
        },
        step: event.step,
        text: event.text,
      };
      let next: BoardState = {
        ...state,
        pullRequests: { ...state.pullRequests, [row.number]: updated },
      };
      const station = StageStation[event.operation];
      if (station !== undefined && event.status !== 'skipped' && !row.merged) {
        next = placeWork(next, `p${row.number}`, 'pr', row.number, station, display);
      }
      if (
        event.status === 'failed' &&
        event.operation === 'ci' &&
        event.text !== '' &&
        updated.ciReason === ''
      ) {
        next = withPullRequest(next, row.number, { ciReason: sentence(event.text) });
      }
      if (event.status === 'failed' && event.operation === 'review') {
        next = withFeed(next, log, [pr(row.number), t(` ${event.text}`, 'bad')]);
      }
      if (event.operation === 'rebase') {
        const key = `rebase:${row.number}`;
        if (event.status === 'active') {
          next =
            changeSystem(next, key, display, () => ({ text: `Rebasing: ${event.text}` }), false) ??
            pushSystem(next, {
              key,
              kind: 'rebase',
              pullRequest: row.number,
              startedDisplay: display,
              startedLog: log,
              state: 'active',
              text: `Rebasing: ${event.text}`,
            });
        } else if (event.status === 'done' || event.status === 'fixed') {
          next =
            changeSystem(next, key, display, () => ({
              state: 'good',
              text: sentence(event.text),
            })) ??
            pushSystem(next, {
              kind: 'rebase',
              pullRequest: row.number,
              startedDisplay: display,
              startedLog: log,
              state: 'good',
              text: sentence(event.text),
            });
        } else if (event.status === 'failed') {
          next = pushSystem(next, {
            kind: 'rebase',
            pullRequest: row.number,
            startedDisplay: display,
            startedLog: log,
            state: 'bad',
            text: `Rebase stopped: ${event.text}`,
          });
          next = auto(
            next,
            display,
            'Two changes touched the same code, so an agent is untangling them',
            'warn',
          );
        }
      }
      return next;
    }
    case 'pr.state':
      return applyPullRequestState(state, event, log, display);
    case 'review.posted': {
      const reviews = {
        approve: state.reviews.approve + (event.verdict === 'APPROVE' ? 1 : 0),
        changes: state.reviews.changes + (event.verdict === 'REQUEST_CHANGES' ? 1 : 0),
        comment: state.reviews.comment + (event.verdict === 'COMMENT' ? 1 : 0),
      };
      const findings = { ...state.findings };
      for (const finding of event.findings) {
        findings[finding.severity] += 1;
      }
      const verdictTone: Tone =
        event.verdict === 'APPROVE' ? 'good' : event.verdict === 'REQUEST_CHANGES' ? 'bad' : 'warn';
      const verdictText =
        event.verdict === 'APPROVE'
          ? 'APPROVE'
          : event.verdict === 'REQUEST_CHANGES'
            ? 'CHANGES REQUESTED'
            : 'COMMENT';
      const count = event.findings.length;
      /* A review posted is the review stage reached, whoever posted it, so the track never skips
         it. */
      const reviewed = lookup(state.pullRequests, event.pullRequest);
      const pullRequests =
        reviewed === undefined
          ? state.pullRequests
          : {
              ...state.pullRequests,
              [event.pullRequest]: {
                ...reviewed,
                stages: {
                  ...reviewed.stages,
                  review: {
                    actor: reviewed.stages.review?.actor ?? 'agent',
                    display,
                    progress: reviewed.stages.review?.progress ?? 0,
                    status:
                      event.verdict === 'REQUEST_CHANGES' ? ('failed' as const) : ('done' as const),
                  },
                },
              },
            };
      let next = pushSystem(
        { ...state, findings, pullRequests, reviews },
        {
          kind: 'review',
          pullRequest: event.pullRequest,
          startedDisplay: display,
          startedLog: log,
          state:
            event.verdict === 'APPROVE'
              ? 'good'
              : event.verdict === 'REQUEST_CHANGES'
                ? 'warn'
                : 'info',
          text:
            event.verdict === 'APPROVE'
              ? 'Review: approved, nothing left to fix'
              : event.verdict === 'REQUEST_CHANGES'
                ? `Review: ${plural(count, 'problem')} found, changes requested`
                : `Review: ${plural(count, 'thing')} to fix before it ships`,
        },
      );
      if (event.verdict === 'REQUEST_CHANGES') {
        next = auto(
          next,
          display,
          `A reviewer agent found ${plural(count, 'problem')} in a change`,
          'warn',
          false,
        );
      }
      return withFeed(next, log, [
        t('review on '),
        pr(event.pullRequest),
        t(': '),
        t(verdictText, verdictTone),
        ...(count > 0 ? [t(` · ${plural(count, 'finding')}`, 'muted')] : []),
      ]);
    }
    case 'rule.read': {
      const next = withStat(state, 'rulesTicked');
      const ticked = changeSystem(
        next,
        `gate:${event.agentId}`,
        display,
        entry => ({
          rules: entry.rules?.map(rule =>
            rule.id === event.rule && rule.readDisplay === null
              ? { ...rule, readDisplay: display }
              : rule,
          ),
        }),
        false,
      );
      return updateAgent(ticked ?? next, event.agentId, row =>
        row.gate === null
          ? row
          : { ...row, gate: { ...row.gate, read: Math.min(row.gate.total, row.gate.read + 1) } },
      );
    }
    case 'run.finished':
      return {
        ...state,
        finished: true,
        summaryDisplay: state.summaryDisplay ?? display,
      };
    case 'run.paused':
      return { ...state, pausePoint: { display, pr: event.pr, reason: event.reason } };
    case 'run.started': {
      let next: BoardState = {
        ...state,
        run: {
          agentCap: event.agentCap,
          label: event.label,
          product: event.product,
          repo: event.repo ?? null,
          runDate: event.runDate,
          scenario: event.scenario,
          session: event.session,
          teammate: event.teammate,
          you: event.you,
        },
      };
      if (event.developers !== undefined && event.developers.length > 0) {
        next = {
          ...next,
          developers: event.developers.map(developer => ({ ...developer, prompts: 0 })),
        };
      } else {
        next = ensureDeveloper(ensureDeveloper(next, event.you), event.teammate);
      }
      return withFeed(next, log, [t('run started', 'accent'), t(` on ${event.product}`)]);
    }
    case 'session.state': {
      const blocked =
        event.state === 'blocked'
          ? [...state.blocked.filter(name => name !== event.session), event.session]
          : state.blocked.filter(name => name !== event.session);
      const done = event.state === 'done' && event.session === state.run?.session;
      return {
        ...state,
        blocked,
        summaryDisplay: done && state.summaryDisplay === null ? display : state.summaryDisplay,
      };
    }
    case 'thread.replied': {
      const threads = {
        declined: state.threads.declined + (event.outcome === 'declined' ? 1 : 0),
        fixed: state.threads.fixed + (event.outcome === 'fixed' ? 1 : 0),
      };
      /* A reply to a review thread means a review was there to answer, even one posted before the
         run began. */
      const answered = lookup(state.pullRequests, event.pullRequest);
      const pullRequests =
        answered === undefined || answered.stages.review !== undefined
          ? state.pullRequests
          : {
              ...state.pullRequests,
              [event.pullRequest]: {
                ...answered,
                stages: {
                  ...answered.stages,
                  review: {
                    actor: 'teammate' as const,
                    display,
                    progress: 0,
                    status: 'done' as const,
                  },
                },
              },
            };
      const next = pushSystem(
        { ...state, pullRequests, threads },
        {
          kind: 'fix',
          pullRequest: event.pullRequest,
          startedDisplay: display,
          startedLog: log,
          state: event.outcome === 'fixed' ? 'good' : 'info',
          tag: event.outcome === 'fixed' ? 'answered' : 'declined',
          text:
            event.outcome === 'fixed'
              ? `Answered a review comment: fixed (${event.text})`
              : `Pushed back on a comment: ${event.text}`,
        },
      );
      return withFeed(next, log, [
        t('thread on '),
        pr(event.pullRequest),
        event.outcome === 'fixed'
          ? t(` fixed in ${event.sha ?? ''}`, 'good')
          : t(' declined with reasons', 'warn'),
        t(` · ${event.text}`, 'muted'),
      ]);
    }
    case 'unattended': {
      const agent =
        event.agentId === null ? undefined : state.agents.find(row => row.id === event.agentId);
      return pushSystem(withStat(state, 'unattended'), {
        agentId: event.agentId,
        kind: 'unattended',
        pullRequest: agent?.pullRequest ?? null,
        startedDisplay: display,
        startedLog: log,
        state: 'info',
        text: event.what,
      });
    }
  }
};

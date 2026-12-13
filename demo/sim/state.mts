import type {
  Model,
  NodeKind,
  NodeState,
  NodeStepKind,
  SimEvent,
  SimEventBody,
} from './events.mts';
import type { Planted, ReviewPlan, ScenarioSeed, WorkSpec } from './scenario.mts';
import type { Handle, Process } from './scheduler.mts';
import type {
  Action,
  Developer,
  DeveloperId,
  Option,
  Pace,
  PauseTrigger,
  Pr,
  Prompt,
  QueueItem,
  StandingOrder,
  WorkOption,
} from './types.mts';
import type {
  CaptionTone,
  Severity,
  Source,
  Stage,
  StageStatus,
} from '../mission-control/src/events.ts';

import { LibraryCounts } from './catalogue.mts';
import { Guardrails } from './guardrails.mts';
import { Rng } from './rng.mts';
import { codeAround } from './scenario.mts';
import { Scheduler, until, wait } from './scheduler.mts';

export const StartMs = Date.parse('2026-12-11T14:00:00.000Z');

export interface Thread {
  body: string;
  excerpt: string[];
  file: string;
  id: string;
  line: number;
  reply: null | { body: string; outcome: 'declined' | 'fixed' };
  resolved: boolean;
  reviewer: DeveloperId;
  severity: Severity;
  /**
   * A few words naming what it is about.
   */
  title: string;
}

export interface CiRun {
  attempt: number;
  cancelled: boolean;
  done: boolean;
  runId: string;
  sha: string;
}

export interface IssueState {
  assignee: DeveloperId | null;
  author: DeveloperId;
  key: null | string;
  labels: string[];
  number: number;
  owner: DeveloperId | null;
  pr: null | number;
  short: string;
  state: 'closed' | 'open';
  title: string;
  work: null | WorkSpec;
}

export interface PrState {
  approvedBy: Set<DeveloperId>;
  author: DeveloperId;
  branch: string;
  busy: boolean;
  changesBy: Set<DeveloperId>;
  checks: Pr['checks'];
  ci: CiRun | null;
  commented: boolean;
  conflict: boolean;
  /**
   * Counts the conflicts the pull request has met, so each one is a separate occurrence.
   */
  conflictCount: number;
  /**
   * The files both sides changed, where a merge left the pull request in conflict.
   */
  conflictFiles: string[];
  /**
   * True once its author turned down a self-review, so nothing waits for one.
   */
  declinedSelfReview: boolean;
  draft: boolean;
  files: string[];
  firstReview: null | ReviewPlan;
  /**
   * The options of the action that opened it: the follow-ups it does without asking.
   */
  follow: Set<Option>;
  head: string;
  holdUntil: number;
  /**
   * The node follow-ups on this pull request grow under: the session that opened it.
   */
  home: null | string;
  homeIsSession: boolean;
  /**
   * True while it holds the plan of its issue and no code, so there is nothing to review yet.
   */
  isPlanOnly: boolean;
  issue: null | number;
  number: number;
  openedAt: number;
  planted: Planted[];
  reviewedHeads: Map<DeveloperId, string>;
  reviewing: Set<DeveloperId>;
  selfReviewed: boolean;
  short: string;
  stackedOn: null | number;
  state: Pr['state'];
  threads: Thread[];
  title: string;
}

/**
 * Defines what happened on a pull request that an option or a standing order would handle.
 */
export type OccurrenceKind =
  | 'ciFailed'
  | 'conflict'
  | 'feedback'
  | 'mergeable'
  | 'opened'
  | 'ready';

export const OrderOfOccurrence = {
  ciFailed: 'fixCi',
  conflict: 'keepRebased',
  feedback: 'addressFeedback',
  mergeable: 'mergeWhenReady',
  opened: 'selfReview',
  ready: null,
} as const satisfies Record<OccurrenceKind, null | StandingOrder>;

const OptionOfOccurrence: Partial<Record<OccurrenceKind, Option>> = {
  ciFailed: 'fixCi',
  feedback: 'addressFeedback',
  mergeable: 'mergeWhenReady',
  opened: 'selfReview',
};

interface OccurrencePrompt extends Prompt {
  kind: OccurrenceKind;
  /**
   * The occurrence it asks about, so one that lapses can be asked about again.
   */
  occurrence: string;
}

/**
 * Describes what a developer said to a plan: go ahead, stop, or change it as the text says.
 */
export type PlanAnswer =
  | {
      /**
       * What the developer asked for with their approval, such as a draft or a self-review.
       */
      options?: readonly (Option | WorkOption)[];
      verdict: 'approved';
    }
  | { change: string; verdict: 'change' }
  | { verdict: 'dropped' };

/**
 * Describes a plan an agent has written and waits on its developer's next words for.
 */
export interface WaitingPlan {
  readonly agentId: string;
  answered: null | PlanAnswer;
  readonly developer: DeveloperId;
  readonly issue: number;
  /**
   * The request the plan belongs to.
   */
  readonly under: string;
}

const SpokenAnswer = {
  always: 'always',
  no: 'no',
  once: 'yes',
} as const satisfies Record<'always' | 'no' | 'once', string>;

/**
 * Describes who started an action and where in the tree it grows.
 */
export interface Origin {
  by: 'autopilot' | 'presenter';
  /**
   * The node the action's skill node grows under; the orchestrator where null.
   */
  under: null | string;
}

export interface DeveloperState {
  active: number;
  developer: Developer;
  /**
   * False once the developer has left the conversation; their pull requests stay.
   */
  here: boolean;
  orders: Set<StandingOrder>;
  root: string;
}

export type ActionRunner = (sim: Sim, action: Action, origin: Origin, queueId: string) => Process;

export const ModelOf = {
  haiku: 'haiku',
  opus: 'opus',
  sonnet: 'sonnet',
} as const satisfies Record<Model, string>;

export const StageForOperation = {
  address: 'address',
  ci: 'ci',
  land: 'land',
  open: 'open',
  rebase: 'rebase',
  review: 'review',
} as const satisfies Record<Stage, string>;

const ProgressOfStatus = {
  active: 0.5,
  done: 1,
  failed: 1,
  fixed: 1,
  skipped: 1,
} as const satisfies Record<StageStatus, number>;

/**
 * Defines how long after a failed CI run is answered a merge waiting on a person may pause the
 * run, in seconds.
 */
const MergePauseDelay = 150;

const OriginOfMode = {
  autonomous: 'autopilot',
  manual: 'presenter',
} as const satisfies Record<'autonomous' | 'manual', Origin['by']>;

/**
 * Holds the world's state and the primitives every flow uses: emitting events, growing the tree,
 * the merge gate, and turning what happens into follow-ups or prompts.
 */
export class Sim {
  public readonly developers = new Map<DeveloperId, DeveloperState>();
  public readonly guards: Guardrails;
  public readonly issues = new Map<number, IssueState>();
  /**
   * Who asked for the merge of a pull request that is still to be opened, by its issue.
   */
  /**
   * The sessions working on an issue, by its number, for one that stacks on it before it has a
   * pull request.
   */
  public readonly issueSessions = new Map<number, Handle>();
  public readonly mergesToCome = new Map<number, DeveloperId>();
  public mode: 'autonomous' | 'manual';
  public readonly pace: Pace;
  public readonly prs = new Map<number, PrState>();
  public readonly rng: Rng;
  public readonly scheduler = new Scheduler();
  public readonly seed: ScenarioSeed;

  public get busy(): boolean {
    return [...this.developers.values()].some(state => state.active > 0);
  }

  public get now(): number {
    return this.scheduler.now;
  }

  /**
   * The developer whose work the run follows: the first who works through agents.
   */
  public get presenter(): DeveloperId | null {
    for (const { developer } of this.developers.values()) {
      switch (developer.works) {
        case 'agents':
          return developer.id;
        case 'hand':
      }
    }
    return null;
  }
  /**
   * The agents still running, by the developer whose work they do.
   */
  #agents = new Map<string, DeveloperId>();
  #events: SimEvent[] = [];
  #hear: ((body: SimEventBody) => void) | null = null;
  #ids = new Map<string, number>();
  /**
   * From when a merge that comes to wait on a person pauses the run: a little after they answer a
   * failed CI run, so the narration has room between the two.
   */
  #mergePauseFrom: null | number = null;
  #nodeCount = 0;
  #nodeDepth = new Map<string, number>();
  #nodeDeveloper = new Map<string, DeveloperId>();
  #nodeName = new Map<string, string>();
  #nodeTopics = new Map<string, Record<string, number>>();
  #occurrences = new Set<string>();
  #pausePlan: readonly PauseTrigger[];
  #pausesReached = 0;
  #plans: WaitingPlan[] = [];
  #promptCount = 0;
  #prompts: OccurrencePrompt[] = [];
  #queue: QueueItem[] = [];
  #runner: ActionRunner;
  #seq = 0;
  #threadCount = 0;

  public constructor(options: {
    mode: 'autonomous' | 'manual';
    pace: Pace;
    pausePlan: readonly PauseTrigger[];
    runner: ActionRunner;
    seed: ScenarioSeed;
    seedNumber: number;
  }) {
    this.mode = options.mode;
    this.#pausePlan = options.pausePlan;
    this.pace = options.pace;
    this.rng = Rng.of(options.seedNumber);
    this.guards = Guardrails.of(this, options.seedNumber);
    this.seed = options.seed;
    this.#runner = options.runner;
    for (const developer of options.seed.developers) {
      this.developers.set(developer.id, {
        active: 0,
        developer,
        here: true,
        orders: new Set(),
        root: `${developer.id}/orchestrator`,
      });
    }
    for (const issue of options.seed.issues) {
      this.issues.set(issue.number, {
        assignee: issue.assignee,
        author: issue.author,
        key: issue.key,
        labels: issue.labels,
        number: issue.number,
        owner: null,
        pr: null,
        short: issue.short,
        state: 'open',
        title: issue.title,
        work: issue.work,
      });
    }
    for (const seed of options.seed.prs) {
      const issue = this.issues.get(seed.issue);
      if (issue !== undefined) {
        issue.pr = seed.number;
        issue.owner = seed.author;
      }
      this.prs.set(seed.number, {
        approvedBy: new Set(),
        author: seed.author,
        branch: seed.branch,
        busy: false,
        changesBy: new Set(),
        checks: 'none',
        ci: null,
        commented: false,
        conflict: false,
        conflictCount: 0,
        conflictFiles: [],
        declinedSelfReview: false,
        draft: false,
        files: seed.files,
        firstReview: seed.firstReview,
        follow: new Set(),
        head: this.rng.sha(),
        holdUntil: 0,
        home: null,
        homeIsSession: false,
        isPlanOnly: false,
        issue: seed.issue,
        number: seed.number,
        openedAt: 0,
        planted: [],
        reviewedHeads: new Map(),
        reviewing: new Set(),
        selfReviewed: true,
        short: seed.short,
        stackedOn: seed.stackedOn,
        state: 'open',
        threads: [],
        title: seed.title,
      });
    }
  }

  public actorOf(developer: DeveloperId): 'agent' | 'teammate' | 'you' {
    switch (this.developer(developer).developer.works) {
      case 'agents':
        return 'agent';
      case 'hand':
        return 'teammate';
    }
  }

  public addThread(
    pr: PrState,
    reviewer: DeveloperId,
    comment: {
      body: string;
      file: string;
      line: number;
      reply: Thread['reply'];
      severity: Severity;
      title: string;
    },
  ): Thread {
    this.#threadCount += 1;
    const thread: Thread = {
      ...comment,
      excerpt: codeAround(comment.file, comment.line),
      id: `c${String(this.#threadCount)}`,
      resolved: false,
      reviewer,
    };
    pr.threads.push(thread);
    return thread;
  }

  public answer(promptId: string, choice: 'always' | 'no' | 'once'): void {
    const prompt = this.#prompts.find(entry => entry.id === promptId);
    if (prompt === undefined) {
      return;
    }
    this.#answered(prompt, SpokenAnswer[choice]);
    this.#answerOccurrence(prompt, choice);
  }

  /**
   * Waits for what a developer says to the plan an agent has just written.
   */
  public *awaitPlan(
    plan: Omit<WaitingPlan, 'answered'>,
  ): Generator<ReturnType<typeof until>, PlanAnswer, void> {
    const waiting: WaitingPlan = { ...plan, answered: null };
    this.#plans.push(waiting);
    yield until(() => waiting.answered !== null);
    this.#plans = this.#plans.filter(entry => entry !== waiting);
    return waiting.answered ?? { verdict: 'dropped' };
  }

  public baseOf(pr: PrState): string {
    if (pr.stackedOn === null) {
      return 'main';
    }
    const below = this.prs.get(pr.stackedOn);
    if (below === undefined) {
      return 'main';
    }
    switch (below.state) {
      case 'closed':
      case 'open':
        return below.branch;
      case 'merged':
        return 'main';
    }
  }

  public caption(text: string, tone: CaptionTone, developer: DeveloperId | null = null): void {
    this.emit('scenario', { developer, kind: 'caption', text, tone });
  }

  public childrenOf(pr: PrState): number[] {
    return [...this.prs.values()].flatMap(other => {
      if (other.stackedOn !== pr.number) {
        return [];
      }
      switch (other.state) {
        case 'closed':
        case 'merged':
          return [];
        case 'open':
          return [other.number];
      }
    });
  }

  public clearConflict(pr: PrState): void {
    pr.conflict = false;
    pr.conflictFiles = [];
  }

  public clearPlanted(pr: PrState): void {
    pr.planted = [];
  }

  /**
   * Records a choice the autopilot made. The presenter's own choices are visible as they happen,
   * so a manual run records none.
   */
  public decide(question: string, chosen: string): void {
    switch (this.mode) {
      case 'autonomous':
        this.emit('sessions', { by: 'autopilot', chosen, kind: 'decision', question });

      case 'manual':
    }
  }

  public depthOf(id: string): number {
    return this.#nodeDepth.get(id) ?? 0;
  }

  public developer(id: DeveloperId): DeveloperState {
    const state = this.developers.get(id);
    if (state === undefined) {
      throw new Error(`No developer ${id}.`);
    }
    return state;
  }

  /**
   * Returns whose node of the work tree one is.
   */
  public developerOf(node: string): DeveloperId {
    const developer = this.#nodeDeveloper.get(node);
    if (developer === undefined) {
      throw new Error(`No node ${node} has been started.`);
    }
    return developer;
  }

  // The work tree.

  public drain(): SimEvent[] {
    const events = this.#events;
    this.#events = [];
    return events;
  }

  public emit(source: Source, body: SimEventBody): void {
    this.#seq += 1;
    this.#events.push({
      ...body,
      at: new Date(StartMs + Math.round(this.now * 1000)).toISOString(),
      seq: this.#seq,
      source,
    } as SimEvent);
    this.#hear?.(body);
  }

  public emitIssue(issue: IssueState): void {
    this.emit('github', {
      author: issue.author,
      issue: issue.number,
      kind: 'issue.state',
      labels: issue.labels,
      pullRequest: issue.pr,
      state: issue.state,
      title: issue.title,
    });
  }

  public emitPr(pr: PrState): void {
    this.emit('github', {
      author: pr.author,
      base: this.baseOf(pr),
      behindBase: pr.conflict ? 1 : 0,
      checks: pr.checks,
      children: this.childrenOf(pr),
      conflict: pr.conflict ? (pr.conflictFiles.at(0) ?? '') : '',
      head: pr.head,
      isDraft: pr.draft,
      isOwn: pr.author === this.presenter,
      issue: pr.issue,
      kind: 'pr.state',
      leftOpen: false,
      merged: pr.state === 'merged',
      pullRequest: pr.number,
      review: this.reviewOf(pr),
      title: pr.title,
      unresolvedThreads: this.unresolvedOf(pr),
    });
  }

  public endNode(id: string, state: 'done' | 'failed', summary?: string): void {
    this.#agents.delete(id);
    this.emit('sessions', {
      id,
      kind: 'node.ended',
      state,
      ...(summary === undefined ? {} : { summary }),
    });
  }

  public enqueue(developer: DeveloperId, text: string, by: QueueItem['by']): QueueItem {
    const item: QueueItem = {
      at: this.now,
      by,
      developer,
      id: `q${String(this.#queue.length + 1)}`,
      state: 'queued',
      text,
    };
    this.#queue.push(item);
    return item;
  }

  /**
   * Puts an issue back on the board for anyone to pick up.
   */
  public freeIssue(number: number): void {
    const issue = this.issues.get(number);
    if (issue !== undefined) {
      issue.owner = null;
      this.emitIssue(issue);
    }
  }

  /**
   * Returns the reason the merge gate refuses a pull request, or null where it would merge.
   */
  public gateOf(pr: PrState): null | string {
    switch (pr.state) {
      case 'closed':
      case 'merged':
        return `#${String(pr.number)} is already ${pr.state}`;
      case 'open':
        break;
    }
    if (pr.stackedOn !== null) {
      switch (this.prs.get(pr.stackedOn)?.state) {
        case 'closed':
        case 'open':
        case undefined:
          return (
            `#${String(pr.number)} is stacked on #${String(pr.stackedOn)}, ` +
            'which has not merged'
          );
        case 'merged':
          break;
      }
    }
    if (pr.draft) {
      return `#${String(pr.number)} is still a draft`;
    }
    if (pr.conflict) {
      return `#${String(pr.number)} conflicts with main`;
    }
    switch (pr.checks) {
      case 'failing':
        return `CI is failing on #${String(pr.number)}`;
      case 'none':
      case 'pending':
        return `CI has not passed on #${String(pr.number)}`;
      case 'passing':
        break;
    }
    switch (this.reviewOf(pr)) {
      case 'approved':
        break;
      case 'changes-requested':
      case 'commented':
      case 'none':
        return `#${String(pr.number)} has no approval`;
    }
    const open = this.unresolvedOf(pr);
    if (open > 0) {
      return `#${String(pr.number)} has ${String(open)} unanswered review ${
        open === 1 ? 'comment' : 'comments'
      }`;
    }
    return null;
  }

  public *hold(pr: PrState): Process {
    yield until(() => this.now >= pr.holdUntil);
  }

  /**
   * True while anything of a developer's is under way. A plan that waits on them is not, nor is
   * the action it belongs to once nothing else in it runs.
   */
  public isWorking(id: DeveloperId): boolean {
    const plans = this.plansOf(id);
    const waiting = new Set(plans.map(({ agentId }) => agentId));
    const running = [...this.#agents].some(([agent, owner]) => owner === id && !waiting.has(agent));
    return running || this.developer(id).active > new Set(plans.map(({ under }) => under)).size;
  }

  /**
   * Adds a developer, or brings back one who left under a new root node. Throws where one of that
   * id is already there.
   */
  public join(developer: Developer): DeveloperState {
    const earlier = this.developers.get(developer.id);
    if (earlier?.here === true) {
      throw new Error(`${developer.name} is already in the conversation.`);
    }
    const state: DeveloperState = {
      active: 0,
      developer,
      here: true,
      orders: new Set(),
      root: this.nextId(`${developer.id}/orchestrator-`),
    };
    this.developers.set(developer.id, state);
    return state;
  }

  /**
   * Returns the issue or pull request a node is named for, or nothing where it is not.
   */
  public labelOf(node: string): string {
    return /^#\d+/.exec(this.#nodeName.get(node) ?? '')?.[0] ?? '';
  }

  /**
   * Drops the questions `stale` picks, whose matter something else has settled, and lets each be
   * asked again if it comes back.
   */
  public lapse(stale: (prompt: Prompt & { kind: OccurrenceKind }) => boolean): void {
    this.#drop(stale, 'no longer needed');
  }

  public leave(id: DeveloperId): void {
    const state = this.developer(id);
    state.here = false;
    this.endNode(state.root, 'done', 'left');
  }

  /**
   * Passes every event to `hear` as it is emitted, which is how a conversation is told in step with
   * the work.
   */
  public listen(hear: (body: SimEventBody) => void): void {
    this.#hear = hear;
  }

  public *lock(pr: PrState): Process {
    yield until(() => !pr.busy);
    pr.busy = true;
  }

  // GitHub state.

  public nameOf(id: DeveloperId): string {
    return this.developers.get(id)?.developer.name ?? id;
  }

  public nextId(prefix: string): string {
    const next = (this.#ids.get(prefix) ?? 0) + 1;
    this.#ids.set(prefix, next);
    return `${prefix}${String(next)}`;
  }

  public nextPrNumber(): number {
    return Math.max(...[...this.issues.keys()], ...[...this.prs.keys()]) + 1;
  }

  public nodeRules(id: string, topic: string, count = 1): void {
    const topics = this.#nodeTopics.get(id) ?? {};
    topics[topic] = Math.min((topics[topic] ?? 0) + count, LibraryCounts[topic] ?? Infinity);
    this.#nodeTopics.set(id, topics);
    this.emit('sessions', { id, kind: 'node.rules', topics: { ...topics } });
  }

  public nodeState(id: string, state: NodeState, detail?: string): void {
    this.emit('sessions', {
      id,
      kind: 'node.state',
      state,
      ...(detail === undefined ? {} : { detail }),
    });
  }

  public nodeStep(
    id: string,
    step: NodeStepKind,
    text: string,
    state: 'done' | 'failed' | 'held' | 'running' = 'done',
  ): void {
    this.emit('sessions', { id, kind: 'node.step', state, step, text });
  }

  /**
   * Hands what happened on a pull request to the option or standing order that covers it, or
   * puts a prompt in the queue. Each occurrence is handled or asked about once.
   */
  public occur(pr: PrState, kind: OccurrenceKind, key: string, would: Action, text: string): void {
    const id = `${kind}:${String(pr.number)}:${key}`;
    if (this.#occurrences.has(id)) {
      return;
    }
    this.#occurrences.add(id);
    const developer = would.developer;
    const option = OptionOfOccurrence[kind];
    const order = OrderOfOccurrence[kind];
    const covered =
      (option !== undefined && pr.follow.has(option)) ||
      (order !== null && this.developer(developer).orders.has(order));
    if (covered) {
      this.start(would, { by: OriginOfMode[this.mode], under: pr.home }, text);
      return;
    }
    const question: OccurrencePrompt = {
      developer,
      id: this.#nextPromptId(),
      kind,
      occurrence: id,
      text: `${text}?`,
      would,
    };
    this.#prompts.push(question);
    this.#question(question, OrderOfOccurrence[kind] === null ? ['y', 'n'] : ['y', 'a', 'n']);
    this.#reachMergePrompt();
  }

  /**
   * True the first time a key is seen, and false after.
   */
  public once(key: string): boolean {
    if (this.#occurrences.has(`once:${key}`)) {
      return false;
    }
    this.#occurrences.add(`once:${key}`);
    return true;
  }

  public *pause(seconds: number): Process {
    yield wait(seconds);
  }

  /**
   * Returns the plans that wait on a developer's next words.
   */
  public plansOf(developer: DeveloperId): WaitingPlan[] {
    return this.#plans.filter(plan => plan.developer === developer && plan.answered === null);
  }

  public pr(number: number): PrState {
    const pr = this.prs.get(number);
    if (pr === undefined) {
      throw new Error(`No pull request #${String(number)}.`);
    }
    return pr;
  }

  public prompts(): Prompt[] {
    return this.#prompts.map(({ developer, id, text, would }) => ({ developer, id, text, would }));
  }

  public prStage(
    pr: PrState,
    operation: Stage,
    status: StageStatus,
    text: string,
    actor: 'agent' | 'teammate' | 'you' = 'agent',
    writer: null | string = null,
  ): void {
    this.emit('board', {
      actor,
      kind: 'pr.stage',
      operation,
      progress: ProgressOfStatus[status],
      pullRequest: pr.number,
      queuePosition: null,
      status,
      step: StageForOperation[operation],
      text,
      writer,
    });
  }

  /**
   * Takes a pull request out of draft.
   */
  public publish(pr: PrState): void {
    pr.draft = false;
  }

  public queue(): QueueItem[] {
    return this.#queue.map(item => ({ ...item }));
  }

  /**
   * Emits the next pause point where the moment is the one the plan names next, so the pause
   * points stop the run in the order the profile lists them and each at most once.
   */
  public reach(trigger: PauseTrigger, reason: string, pr: null | number): void {
    if (this.#pausePlan[this.#pausesReached] === trigger) {
      this.#pausesReached += 1;
      this.emit('scenario', { kind: 'run.paused', pr, reason });
    }
  }

  // Locks.

  public release(pr: PrState): void {
    pr.busy = false;
  }

  public reviewOf(pr: PrState): Pr['review'] {
    if (pr.changesBy.size > 0) {
      return 'changes-requested';
    }
    if (pr.approvedBy.size > 0) {
      return 'approved';
    }
    return pr.commented ? 'commented' : 'none';
  }

  /**
   * Closes a question with words that are neither yes nor no, and lets it be asked again while its
   * matter still stands. Returns false where there is no such question.
   */
  public setAside(promptId: string, words: string): boolean {
    const before = this.#prompts.length;
    this.#drop(prompt => prompt.id === promptId, words);
    return this.#prompts.length < before;
  }

  public setOrder(developer: DeveloperId, order: StandingOrder, on: boolean): void {
    const state = this.developer(developer);
    if (on) {
      state.orders.add(order);
    } else {
      state.orders.delete(order);
    }
    if (!on) {
      return;
    }
    for (const prompt of this.#prompts.filter(
      ({ developer: asked, kind }) => asked === developer && OrderOfOccurrence[kind] === order,
    )) {
      this.#answered(prompt, 'always');
      this.#resolvePrompt(prompt, true);
    }
  }

  // The queue, prompts and standing orders.

  public setQueueState(id: string, state: NodeState): void {
    const item = this.#queue.find(entry => entry.id === id);
    if (item !== undefined) {
      item.state = state;
    }
  }

  public spawn(process: Process): Handle {
    return this.scheduler.spawn(process);
  }

  public stackDepthOf(pr: PrState): number {
    const below = pr.stackedOn === null ? undefined : this.prs.get(pr.stackedOn);
    return below === undefined ? 0 : 1 + this.stackDepthOf(below);
  }

  public start(action: Action, origin: Origin, text: string): string {
    if (action.do === 'workOnIssues') {
      for (const number of action.issues) {
        const issue = this.issues.get(number);
        if (issue !== undefined) {
          issue.owner = action.developer;
        }
      }
    }
    const item = this.enqueue(action.developer, text, origin.by);
    const state = this.developer(action.developer);
    state.active += 1;
    if (state.active === 1) {
      this.nodeState(state.root, 'running');
    }
    this.spawn(this.#run(action, origin, item.id, state));
    return item.id;
  }

  public startNode(options: {
    developer: DeveloperId;
    kind: NodeKind;
    label?: string;
    model?: Model;
    name: string;
    parent: null | string;
  }): string {
    this.#nodeCount += 1;
    return this.startNodeWithId(`n${String(this.#nodeCount)}`, options);
  }

  public startNodeWithId(
    id: string,
    options: {
      developer: DeveloperId;
      kind: NodeKind;
      label?: string;
      model?: Model;
      name: string;
      parent: null | string;
    },
  ): string {
    const depth = options.parent === null ? 0 : (this.#nodeDepth.get(options.parent) ?? 0) + 1;
    this.#nodeDepth.set(id, depth);
    this.#nodeDeveloper.set(id, options.developer);
    this.#nodeName.set(id, options.name);
    switch (options.kind) {
      case 'agent':
        this.#agents.set(id, options.developer);
        break;
      case 'session':
      case 'skill':
    }
    this.emit('sessions', {
      depth,
      developer: options.developer,
      id,
      kind: 'node.started',
      ...(options.label === undefined ? {} : { label: options.label }),
      ...(options.model === undefined ? {} : { model: options.model }),
      name: options.name,
      node: options.kind,
      parent: options.parent,
    });
    return id;
  }

  /**
   * True where the developer has a conversation that Claude's side can be told in.
   */
  public talks(id: DeveloperId): boolean {
    const state = this.developers.get(id);
    if (this.#hear === null || state?.here !== true) {
      return false;
    }
    switch (state.developer.works) {
      case 'agents':
        return true;
      case 'hand':
        return false;
    }
  }

  /**
   * Says a line on Claude's side of a developer's conversation, where they have one.
   */
  public tell(developer: DeveloperId, text: string): void {
    if (this.talks(developer)) {
      this.emit('sessions', { developer, kind: 'chat.message', text });
    }
  }

  /**
   * Shows a developer a plan in their conversation, or the plan as they have had it changed.
   */
  public tellPlan(
    developer: DeveloperId,
    plan: {
      id: string;
      issue: number;
      lines: { isChanged: boolean; text: string }[];
      revision: number;
    },
  ): void {
    if (this.talks(developer)) {
      this.emit('sessions', { developer, kind: 'chat.plan', ...plan });
    }
  }

  public topicsOf(id: string): Record<string, number> {
    return { ...(this.#nodeTopics.get(id) ?? {}) };
  }

  public unresolvedOf(pr: PrState): number {
    return pr.threads.filter(thread => !thread.resolved).length;
  }

  /**
   * Returns whose something is, as a sentence says it.
   */
  public whoseOf(id: DeveloperId): string {
    const name = this.nameOf(id);
    return name === 'Teammate' ? "the Teammate's" : `${name}'s`;
  }

  #answered(prompt: OccurrencePrompt, answer: string): void {
    if (this.talks(prompt.developer)) {
      this.emit('sessions', {
        answer,
        developer: prompt.developer,
        id: prompt.id,
        kind: 'chat.answered',
      });
    }
  }

  #answerOccurrence(prompt: OccurrencePrompt, choice: 'always' | 'no' | 'once'): void {
    switch (choice) {
      case 'always':
        this.#resolvePrompt(prompt, true);
        this.#makeStanding(prompt);
        break;
      case 'no':
        this.#prompts = this.#prompts.filter(entry => entry !== prompt);
        this.decide(prompt.text, 'not now');
        this.#declined(prompt);
        break;
      case 'once':
        this.#resolvePrompt(prompt, true);
        break;
    }
    switch (prompt.kind) {
      case 'ciFailed':
        this.#armMergePause();
        break;
      case 'conflict':
      case 'feedback':
      case 'mergeable':
      case 'opened':
      case 'ready':
        break;
    }
  }

  /**
   * Arms the merge pause point when a person first answers a failed CI run.
   */
  #armMergePause(): void {
    if (this.#mergePauseFrom !== null) {
      return;
    }
    this.#mergePauseFrom = this.now + MergePauseDelay;
    this.spawn(
      (function* settle(sim: Sim): Process {
        yield wait(MergePauseDelay);
        sim.#reachMergePrompt();
      })(this),
    );
  }

  /**
   * Notes a self-review its author turned down on each pull request it was asked about.
   */
  #declined({ would }: OccurrencePrompt): void {
    if (would.do === 'reviewPrs') {
      for (const number of would.prs) {
        this.pr(number).declinedSelfReview = true;
      }
    }
  }

  /**
   * Closes each question `picked` chooses with an answer, and forgets it was asked.
   */
  #drop(picked: (prompt: OccurrencePrompt) => boolean, answer: string): void {
    for (const prompt of this.#prompts.filter(picked)) {
      this.#prompts = this.#prompts.filter(entry => entry !== prompt);
      this.#occurrences.delete(prompt.occurrence);
      this.#answered(prompt, answer);
    }
  }

  /**
   * Makes a yes the answer to every later question of its kind, where an order covers the kind.
   */
  #makeStanding({ developer, kind }: OccurrencePrompt): void {
    const order = OrderOfOccurrence[kind];
    if (order !== null) {
      this.setOrder(developer, order, true);
    }
  }

  #nextPromptId(): string {
    this.#promptCount += 1;
    return `p${String(this.#promptCount)}`;
  }

  /**
   * Asks a question in its developer's conversation, where the run is one.
   */
  #question(prompt: OccurrencePrompt, choices: ('a' | 'n' | 'y')[]): void {
    if (this.talks(prompt.developer)) {
      this.emit('sessions', {
        choices,
        developer: prompt.developer,
        id: prompt.id,
        kind: 'chat.question',
        prompt: prompt.text,
      });
    }
  }

  /**
   * Reaches the merge pause point where it is armed and a merge waits on a person, so the pause
   * follows the answer to a failed CI run rather than coming before it.
   */
  #reachMergePrompt(): void {
    if (this.#mergePauseFrom === null || this.now < this.#mergePauseFrom) {
      return;
    }
    const waiting = this.#prompts.find(prompt => prompt.kind === 'mergeable');
    if (waiting !== undefined) {
      const number = waiting.would.do === 'merge' ? waiting.would.pr : null;
      this.reach('mergePrompt', `${waiting.text.replace(/\?$/, '')}`, number);
    }
  }

  #resolvePrompt(prompt: OccurrencePrompt, run: boolean): void {
    this.#prompts = this.#prompts.filter(entry => entry !== prompt);
    if (run) {
      this.start(
        prompt.would,
        { by: OriginOfMode[this.mode], under: null },
        prompt.text.replace(/\?$/, ''),
      );
    }
  }

  *#run(action: Action, origin: Origin, queueId: string, state: DeveloperState): Process {
    this.setQueueState(queueId, 'running');
    let ok = true;
    try {
      yield* this.#runner(this, action, origin, queueId);
    } catch (error) {
      ok = false;
      throw error;
    } finally {
      this.setQueueState(queueId, ok ? 'done' : 'failed');
      state.active -= 1;
      if (state.active === 0) {
        this.nodeState(state.root, 'queued', 'idle');
      }
    }
  }
}

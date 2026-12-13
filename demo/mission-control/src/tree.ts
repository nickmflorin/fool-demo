import type { NodeKind, NodeState, NodeStepKind, RunEvent, Stage } from './events.ts';

import { lookup } from './lookup.ts';
import { baseName, plainResult, plural } from './words.ts';

/**
 * Defines what a line of the work tree is: a session, an agent, a skill, or a step inside one of
 * them.
 */
export type TreeKind = 'step' | NodeKind;

export interface TreeNode {
  children: string[];
  depth: number;
  detail: null | string;
  developer: string;
  ended: null | number;
  endedLog: null | number;
  /**
   * True for an agent another agent launched, drawn hollow to show how deep the delegation goes.
   */
  hollow: boolean;
  id: string;
  kind: TreeKind;
  label: null | string;
  model: null | string;
  name: string;
  parent: null | string;
  /**
   * The ids of the distinct rules the node has read, by topic, where the log names them.
   */
  ruleIds: Record<string, readonly string[]>;
  started: number;
  startedLog: number;
  state: NodeState;
  step: NodeStepKind | null;
  summary: null | string;
  /**
   * How many distinct rules the node has read, by topic.
   */
  topics: Record<string, number>;
  /**
   * When anything last happened on the node, for follow mode.
   */
  touched: number;
}

export interface WorkTree {
  derive: Derive;
  developers: { login: string; name: string }[];
  /**
   * The instant the run finished, if it has: everything finished then folds at once rather than
   * after the usual pause.
   */
  finished: null | number;
  /**
   * True once the log carries node events of its own, so nothing is derived from the older kinds.
   */
  native: boolean;
  nodes: Record<string, TreeNode>;
  /**
   * When each agent last read a rule of each topic, for the rules panel's "reading now".
   */
  reading: Record<string, Record<string, number>>;
  roots: Record<string, string>;
  /**
   * The ids of the distinct rules read across the run, by topic, where the log names them.
   */
  ruleIds: Record<string, readonly string[]>;
  /**
   * How many distinct rules were read across the run, by topic.
   */
  topics: Record<string, number>;
}

/**
 * What the adapter remembers while it builds a tree from a log that carries no node events.
 */
interface Derive {
  /**
   * True for a developer whose fleet has launched an agent, false for one seen working by hand,
   * absent until either.
   */
  fleets: Record<string, boolean>;
  issueTitles: Record<number, string>;
  merged: Record<number, boolean>;
  prAuthor: Record<number, string>;
  prIssue: Record<number, null | number>;
  prTitles: Record<number, string>;
  /**
   * The session node each piece of work sits in, keyed by developer and issue or pull request.
   */
  work: Record<string, string>;
  you: string;
}

export const initialTree = (): WorkTree => ({
  derive: {
    fleets: {},
    issueTitles: {},
    merged: {},
    prAuthor: {},
    prIssue: {},
    prTitles: {},
    work: {},
    you: '',
  },
  developers: [],
  finished: null,
  native: false,
  nodes: {},
  reading: {},
  roots: {},
  ruleIds: {},
  topics: {},
});

const TopicCase: Record<string, string> = {
  jsdoc: 'JSDoc',
  react: 'React',
  typescript: 'TypeScript',
};

/**
 * Returns the topic a rule belongs to: the folder that holds it, as the decisions on the work tree
 * name topics.
 */
export const topicOf = (rule: string): string => {
  const parts = rule.split('/').filter(part => part !== '');
  const folder = parts.length >= 2 ? parts[parts.length - 2] : (parts[0] ?? 'other');
  return TopicCase[folder] ?? folder.replace(/-/g, ' ');
};

const Reviewers = new Set(['pr-finding-refuter', 'pr-lens-reviewer', 'pr-rule-reviewer']);

/**
 * The tree with one node changed, copied so a fold that started from an earlier state keeps it.
 */
const withNode = (tree: WorkTree, node: TreeNode): WorkTree => ({
  ...tree,
  nodes: { ...tree.nodes, [node.id]: node },
});

const childrenOf = (tree: WorkTree, id: string): TreeNode[] =>
  (lookup(tree.nodes, id)?.children ?? []).flatMap(child => {
    const node = lookup(tree.nodes, child);
    return node === undefined ? [] : [node];
  });

interface Start {
  depth?: number;
  developer: string;
  hollow?: boolean;
  id: string;
  kind: TreeKind;
  label?: null | string;
  model?: null | string;
  name: string;
  parent: null | string;
  state?: NodeState;
  step?: NodeStepKind | null;
}

const start = (tree: WorkTree, spec: Start, log: number, display: number): WorkTree => {
  if (lookup(tree.nodes, spec.id) !== undefined) {
    return tree;
  }
  const parent = spec.parent === null ? undefined : tree.nodes[spec.parent];
  const node: TreeNode = {
    children: [],
    depth: spec.depth ?? (parent === undefined ? 0 : parent.depth + 1),
    detail: null,
    developer: spec.developer,
    ended: null,
    endedLog: null,
    hollow: spec.hollow ?? false,
    id: spec.id,
    kind: spec.kind,
    label: spec.label ?? null,
    model: spec.model ?? null,
    name: spec.name,
    parent: parent === undefined ? null : parent.id,
    ruleIds: {},
    started: display,
    startedLog: log,
    state: spec.state ?? 'running',
    step: spec.step ?? null,
    summary: null,
    topics: {},
    touched: display,
  };
  let next = withNode(tree, node);
  if (parent !== undefined) {
    next = withNode(next, { ...parent, children: [...parent.children, node.id], touched: display });
  } else if (lookup(next.roots, spec.developer) === undefined) {
    next = { ...next, roots: { ...next.roots, [spec.developer]: node.id } };
  }
  if (!next.developers.some(row => row.login === spec.developer)) {
    next = {
      ...next,
      developers: [...next.developers, { login: spec.developer, name: spec.developer }],
    };
  }
  return next;
};

const setState = (
  tree: WorkTree,
  id: string,
  state: NodeState,
  detail: null | string | undefined,
  display: number,
): WorkTree => {
  const node = lookup(tree.nodes, id);
  if (node === undefined) {
    return tree;
  }
  return withNode(tree, {
    ...node,
    detail: detail === undefined ? node.detail : detail,
    state,
    touched: display,
  });
};

const end = (
  tree: WorkTree,
  id: string,
  state: 'done' | 'failed',
  summary: null | string,
  log: number,
  display: number,
): WorkTree => {
  const node = lookup(tree.nodes, id);
  if (node?.ended !== null) {
    return tree;
  }
  return withNode(tree, {
    ...node,
    detail: null,
    ended: display,
    endedLog: log,
    state,
    summary: summary ?? node.summary,
    touched: display,
  });
};

/**
 * Ends the writes a node still has held. A write it gave up is never told as released, and it would
 * otherwise look held for the rest of the run.
 */
const giveUpHolds = (tree: WorkTree, id: string, log: number, display: number): WorkTree => {
  const next = childrenOf(tree, id).reduce((all, child) => {
    switch (child.state) {
      case 'held':
        switch (child.step) {
          case 'check':
          case 'ci':
          case 'merge':
          case 'note':
          case null:
          case 'push':
          case 'rebase':
          case 'review':
            return all;
          case 'gate':
            return end(all, child.id, 'done', null, log, display);
        }
      case 'done':
      case 'failed':
      case 'queued':
      case 'retrying':
      case 'running':
        return all;
    }
  }, tree);
  const node = lookup(next.nodes, id);
  if (next === tree || node?.ended !== null) {
    return next;
  }
  switch (node.state) {
    case 'done':
    case 'failed':
    case 'queued':
    case 'retrying':
    case 'running':
      return next;
    case 'held':
      return withNode(next, { ...node, detail: null, state: 'running' });
  }
};

/**
 * Returns the session or the agent that started what hangs under a node, which is the node itself
 * unless it is a skill.
 */
const callerAt = (tree: WorkTree, id: string): string => {
  const node = lookup(tree.nodes, id);
  switch (node?.kind) {
    case 'agent':
    case 'session':
    case 'step':
    case undefined:
      return id;
    case 'skill':
      return node.parent === null ? id : callerAt(tree, node.parent);
  }
};

const HandStep: Record<Stage, NodeStepKind> = {
  address: 'push',
  ci: 'ci',
  land: 'merge',
  open: 'push',
  rebase: 'rebase',
  review: 'review',
};

const HandWords: Record<Stage, string> = {
  address: 'answers the review',
  ci: 'CI',
  land: 'merge',
  open: 'opens the pull request',
  rebase: 'rebase',
  review: 'review',
};

/**
 * Adds a step under a node, or moves the node's last step on where it is the same kind and still
 * under way.
 */
const step = (
  tree: WorkTree,
  id: string,
  kind: NodeStepKind,
  text: string,
  state: 'done' | 'failed' | 'held' | 'running',
  log: number,
  display: number,
): WorkTree => {
  const node = lookup(tree.nodes, id);
  if (node === undefined) {
    return tree;
  }
  const last = childrenOf(tree, id)
    .reverse()
    .find(child => child.kind === 'step');
  if (last?.step === kind) {
    switch (last.state) {
      case 'done':
      case 'failed':
      case 'queued':
      case 'retrying':
        break;
      case 'held':
      case 'running': {
        const moved: TreeNode = { ...last, name: text, state, touched: display };
        const seen = { ...node, touched: display };
        switch (state) {
          case 'done':
          case 'failed':
            return withNode(withNode(tree, { ...moved, ended: display, endedLog: log }), seen);
          case 'held':
          case 'running':
            return withNode(withNode(tree, moved), seen);
        }
      }
    }
  }
  const stepId = `${id}#${node.children.length}`;
  const next = start(
    tree,
    {
      developer: node.developer,
      id: stepId,
      kind: 'step',
      name: text,
      parent: id,
      state,
      step: kind,
    },
    log,
    display,
  );
  return state === 'done' || state === 'failed'
    ? end(next, stepId, state, null, log, display)
    : next;
};

/**
 * The distinct ids of two lists, in the order first read.
 */
const union = (a: readonly string[] = [], b: readonly string[]): string[] => [
  ...new Set([...a, ...b]),
];

/**
 * Records rules a node read. A rule read twice is still one rule loaded, so a topic counts distinct
 * rules: the distinct ids where the log names them, and otherwise the most it has reported at once,
 * never a sum of reports.
 */
const addRules = (
  tree: WorkTree,
  id: string,
  topics: Record<string, number>,
  ids: Record<string, readonly string[]> | undefined,
  display: number,
): WorkTree => {
  const node = lookup(tree.nodes, id);
  if (node === undefined) {
    return tree;
  }
  const mine = { ...node.topics };
  const all = { ...tree.topics };
  const mineIds = { ...node.ruleIds };
  const allIds = { ...tree.ruleIds };
  const reading = { ...tree.reading };
  for (const [topic, count] of Object.entries(topics)) {
    const read = ids?.[topic];
    if (read === undefined) {
      mine[topic] = Math.max(mine[topic] ?? 0, count);
      all[topic] = Math.max(all[topic] ?? 0, count);
    } else {
      mineIds[topic] = union(mineIds[topic], read);
      allIds[topic] = union(allIds[topic], read);
      mine[topic] = Math.max(mine[topic] ?? 0, mineIds[topic].length);
      all[topic] = Math.max(all[topic] ?? 0, allIds[topic].length);
    }
    reading[topic] = { ...reading[topic], [id]: display };
  }
  return {
    ...withNode(tree, { ...node, ruleIds: mineIds, topics: mine, touched: display }),
    reading,
    ruleIds: allIds,
    topics: all,
  };
};

const NodeEventKinds = [
  'developer.joined',
  'node.ended',
  'node.rules',
  'node.started',
  'node.state',
  'node.step',
  'run.finished',
  'run.started',
] as const satisfies readonly RunEvent['kind'][];

type NodeEventKind = (typeof NodeEventKinds)[number];

type NodeEvent = Extract<RunEvent, { kind: NodeEventKind }>;

const isNodeEvent = (event: RunEvent): event is NodeEvent =>
  NodeEventKinds.includes(event.kind as NodeEventKind);

/**
 * Folds one run event into the tree. A log with node events is read as it is; an older one is
 * turned into a tree here.
 */
export const reduceTree = (
  tree: WorkTree,
  event: RunEvent,
  log: number,
  display: number,
): WorkTree => {
  if (!isNodeEvent(event)) {
    return tree.native ? tree : derive(tree, event, log, display);
  }
  switch (event.kind) {
    case 'developer.joined':
      return tree.developers.some(developer => developer.login === event.developer)
        ? tree
        : {
            ...tree,
            developers: [...tree.developers, { login: event.developer, name: event.name }],
          };
    case 'node.ended':
      return end(
        giveUpHolds(tree, event.id, log, display),
        event.id,
        event.state,
        plainResult(event.summary ?? '', lookup(tree.nodes, event.id)?.label ?? null),
        log,
        display,
      );
    case 'node.rules':
      return addRules(tree, event.id, event.topics, event.rules, display);
    case 'node.started': {
      const base = tree.native
        ? tree
        : { ...initialTree(), developers: tree.developers, native: true };
      const parent = event.parent === null ? undefined : base.nodes[event.parent];
      return start(
        // Whoever starts an agent has handed the work on.
        event.node === 'agent' && event.parent !== null
          ? giveUpHolds(base, callerAt(base, event.parent), log, display)
          : base,
        {
          depth: event.depth,
          developer: event.developer,
          hollow: event.node === 'agent' && parent?.kind === 'agent',
          id: event.id,
          kind: event.node,
          label: event.label ?? null,
          model: event.model ?? null,
          name: event.name,
          parent: event.parent,
        },
        log,
        display,
      );
    }
    case 'node.state':
      return setState(
        event.state === 'queued' ? giveUpHolds(tree, event.id, log, display) : tree,
        event.id,
        event.state,
        event.detail ?? null,
        display,
      );
    case 'node.step':
      return step(tree, event.id, event.step, event.text, event.state, log, display);
    case 'run.finished':
      return finishRun(tree, log, display);
    case 'run.started': {
      const developers =
        event.developers ?? [event.you, event.teammate].map(login => ({ login, name: login }));
      const next = { ...tree, derive: { ...tree.derive, you: event.you }, developers };
      return next.native ? next : orchestrators(next, log, display);
    }
  }
};

/**
 * Ends everything still open when the run ends, a step by hand included, so nothing spins after
 * it, whether the log names its own nodes or the tree is derived.
 */
const finishRun = (tree: WorkTree, log: number, display: number): WorkTree =>
  Object.values(tree.nodes)
    .filter(node => node.ended === null && node.parent !== null)
    .reduce<WorkTree>((next, node) => end(next, node.id, 'done', null, log, display), {
      ...tree,
      finished: display,
      // The developers' own sessions stay open, with nothing left to do.
      nodes: Object.fromEntries(
        Object.entries(tree.nodes).map(([id, node]) => [
          id,
          node.parent === null ? { ...node, detail: 'finished' } : node,
        ]),
      ),
    });

const orchestrators = (tree: WorkTree, log: number, display: number): WorkTree =>
  tree.developers.reduce(
    (next, developer) =>
      start(
        next,
        {
          developer: developer.login,
          id: `dev:${developer.login}`,
          kind: 'session',
          name: `${developer.name} · orchestrator`,
          parent: null,
        },
        log,
        display,
      ),
    tree,
  );

const developerOf = (tree: WorkTree, login: null | string | undefined): string => {
  const known = login ?? tree.derive.you;
  return known === '' ? (tree.developers[0]?.login ?? 'you') : known;
};

const ensureRoot = (tree: WorkTree, developer: string, log: number, display: number): WorkTree => {
  if (lookup(tree.nodes, `dev:${developer}`) !== undefined) {
    return tree;
  }
  return start(
    tree,
    {
      developer,
      id: `dev:${developer}`,
      kind: 'session',
      name: `${
        tree.developers.find(row => row.login === developer)?.name ?? developer
      } · orchestrator`,
      parent: null,
    },
    log,
    display,
  );
};

/**
 * Returns the session a developer's work on an issue or a pull request sits in, made on first use:
 * under the backlog skill for the developer's own work, and straight under the orchestrator for a
 * review of someone else's.
 */
const workSession = (
  tree: WorkTree,
  developer: string,
  issue: null | number,
  pullRequest: null | number,
  log: number,
  display: number,
): { id: null | string; tree: WorkTree } => {
  const { derive: memory } = tree;
  const author = pullRequest === null ? developer : (memory.prAuthor[pullRequest] ?? developer);
  const own = author === developer || issue !== null;
  const linked = own
    ? (issue ?? (pullRequest === null ? null : (memory.prIssue[pullRequest] ?? null)))
    : null;
  if (linked === null && pullRequest === null) {
    return { id: null, tree };
  }
  const key = linked === null ? `${developer}:pr${pullRequest}` : `${developer}:${linked}`;
  const known = lookup(memory.work, key);
  if (known !== undefined) {
    return { id: known, tree };
  }
  let next = ensureRoot(tree, developer, log, display);
  let parent = `dev:${developer}`;
  next = labelRoot(next, developer);
  if (own && memory.fleets[developer] === true) {
    const backlog = `backlog:${developer}`;
    next = start(
      next,
      {
        developer,
        id: backlog,
        kind: 'skill',
        label: 'picks issues',
        name: 'backlog-working',
        parent,
      },
      log,
      display,
    );
    parent = backlog;
  }
  const reviewedTitle = pullRequest === null ? '' : (memory.prTitles[pullRequest] ?? '');
  const title =
    linked === null
      ? `reviews #${pullRequest} ${reviewedTitle}`
      : `issue #${linked} ${memory.issueTitles[linked] ?? ''}`;
  const id = `work:${key}`;
  next = start(next, { developer, id, kind: 'session', name: title.trim(), parent }, log, display);
  return {
    id,
    tree: { ...next, derive: { ...next.derive, work: { ...next.derive.work, [key]: id } } },
  };
};

/**
 * Returns the running agent of a type on a pull request, for a reviewer's sub-agents and a review's
 * posted step.
 */
const runningAgent = (
  tree: WorkTree,
  type: string,
  pullRequest: null | number,
): TreeNode | undefined =>
  Object.values(tree.nodes)
    .filter(node => node.kind === 'agent' && node.name === type && node.ended === null)
    .filter(node => pullRequest === null || node.label === `#${pullRequest}`)
    .sort((a, b) => b.started - a.started)[0];

/**
 * Ends a skill node once every agent under it has ended.
 */
const settleSkill = (tree: WorkTree, id: null | string, log: number, display: number): WorkTree => {
  const skill = id === null ? undefined : lookup(tree.nodes, id);
  if (skill?.kind !== 'skill' || skill.ended !== null || skill.id.startsWith('backlog:')) {
    return tree;
  }
  const agents = childrenOf(tree, skill.id).filter(node => node.kind === 'agent');
  if (agents.length === 0 || agents.some(node => node.ended === null)) {
    return tree;
  }
  const failed = agents.some(node => node.state === 'failed');
  return end(tree, skill.id, failed ? 'failed' : 'done', null, log, display);
};

const VerdictText: Record<string, string> = {
  APPROVE: 'approved',
  COMMENT: 'commented',
  REQUEST_CHANGES: 'changes requested',
};

const DerivedEventKinds = [
  'agent.finished',
  'agent.launched',
  'agent.progress',
  'ci.run',
  'gate.held',
  'gate.released',
  'guard',
  'issue.state',
  'pr.stage',
  'pr.state',
  'review.posted',
  'rule.read',
] as const satisfies readonly RunEvent['kind'][];

type DerivedEventKind = (typeof DerivedEventKinds)[number];

type DerivedEvent = Extract<RunEvent, { kind: DerivedEventKind }>;

const isDerivedEvent = (event: RunEvent): event is DerivedEvent =>
  DerivedEventKinds.includes(event.kind as DerivedEventKind);

const derive = (tree: WorkTree, event: RunEvent, log: number, display: number): WorkTree => {
  if (!isDerivedEvent(event)) {
    return tree;
  }
  const memory = tree.derive;
  switch (event.kind) {
    case 'agent.finished': {
      const node = lookup(tree.nodes, event.agentId);
      const next = end(
        tree,
        event.agentId,
        event.status === 'completed' ? 'done' : 'failed',
        null,
        log,
        display,
      );
      return settleSkill(next, node?.parent ?? null, log, display);
    }
    case 'agent.launched': {
      const developer = developerOf(tree, event.developer);
      let next = ensureRoot(
        { ...tree, derive: { ...memory, fleets: { ...memory.fleets, [developer]: true } } },
        developer,
        log,
        display,
      );
      next = labelRoot(next, developer);
      const reviewer = Reviewers.has(event.agentType)
        ? runningAgent(next, 'pr-reviewer', event.pullRequest)
        : undefined;
      let parent: string;
      if (reviewer === undefined) {
        const session = workSession(next, developer, event.issue, event.pullRequest, log, display);
        next = session.tree;
        const holder = session.id ?? `dev:${developer}`;
        const skill = event.skill ?? null;
        if (skill === null) {
          parent = holder;
        } else {
          const siblings = childrenOf(next, holder);
          const open = siblings.find(
            node => node.kind === 'skill' && node.name === skill && node.ended === null,
          );
          const skillId = open?.id ?? `${holder}/${skill}#${siblings.length}`;
          next = start(
            next,
            { developer, id: skillId, kind: 'skill', name: skill, parent: holder },
            log,
            display,
          );
          parent = skillId;
        }
      } else {
        parent = reviewer.id;
      }
      return start(
        next,
        {
          developer,
          hollow: reviewer !== undefined,
          id: event.agentId,
          kind: 'agent',
          label: event.pullRequest === null ? null : `#${event.pullRequest}`,
          model: event.model,
          name: event.agentType,
          parent,
        },
        log,
        display,
      );
    }
    case 'agent.progress':
      return setState(tree, event.agentId, 'running', event.state, display);
    case 'ci.run': {
      const author = lookup(memory.prAuthor, event.pullRequest);
      if (author === undefined || event.state === 'cancelled') {
        return tree;
      }
      const session = workSession(tree, author, null, event.pullRequest, log, display);
      if (session.id === null) {
        return session.tree;
      }
      const state =
        event.state === 'started' ? 'running' : event.state === 'passed' ? 'done' : 'failed';
      const text =
        event.state === 'started'
          ? `CI runs on #${event.pullRequest}`
          : `CI ${event.state} on #${event.pullRequest}`;
      return step(session.tree, session.id, 'ci', text, state, log, display);
    }
    case 'gate.held': {
      const topics = [...new Set(event.rules.map(rule => topicOf(rule.id)))].join(', ');
      return step(
        tree,
        event.agentId,
        'gate',
        `write held: ${baseName(event.file)} → reads ${plural(event.rules.length, 'rule')}${
          topics === '' ? '' : ` (${topics})`
        }`,
        'held',
        log,
        display,
      );
    }
    case 'gate.released': {
      const held = childrenOf(tree, event.agentId)
        .reverse()
        .find(child => child.step === 'gate');
      const text =
        held === undefined ? `write released: ${baseName(event.file)}` : `${held.name} → released`;
      return step(tree, event.agentId, 'gate', text, 'done', log, display);
    }
    case 'guard':
      if (event.decision !== 'deny' || event.agentId === null) {
        return tree;
      }
      return step(
        tree,
        event.agentId,
        'note',
        `a safety rule stopped it: ${event.summary}`,
        'failed',
        log,
        display,
      );
    case 'issue.state': {
      const next = {
        ...tree,
        derive: { ...memory, issueTitles: { ...memory.issueTitles, [event.issue]: event.title } },
      };
      return renameWork(next, (key, node) =>
        key.endsWith(`:${event.issue}`) && node.name === `issue #${event.issue}`
          ? `issue #${event.issue} ${event.title}`
          : null,
      );
    }
    case 'pr.stage': {
      /* Work a person does by hand has no agent under it, so it shows as steps on the pull
         request's session. */
      if (event.actor === 'agent') {
        return tree;
      }
      const author = lookup(memory.prAuthor, event.pullRequest);
      if (author === undefined) {
        return tree;
      }
      const person = developerOf(tree, author);
      const seen =
        lookup(memory.fleets, person) === undefined
          ? labelRoot(
              { ...tree, derive: { ...memory, fleets: { ...memory.fleets, [person]: false } } },
              person,
            )
          : tree;
      const session = workSession(seen, person, null, event.pullRequest, log, display);
      if (session.id === null) {
        return session.tree;
      }
      const state =
        event.status === 'active' ? 'running' : event.status === 'failed' ? 'failed' : 'done';
      const words =
        event.text === ''
          ? HandWords[event.operation]
          : `${HandWords[event.operation]}: ${event.text}`;
      return step(
        session.tree,
        session.id,
        HandStep[event.operation],
        `by hand · ${words}`,
        state,
        log,
        display,
      );
    }
    case 'pr.state': {
      let next: WorkTree = {
        ...tree,
        derive: {
          ...memory,
          merged: { ...memory.merged, [event.pullRequest]: event.merged },
          prAuthor: { ...memory.prAuthor, [event.pullRequest]: event.author },
          prIssue: { ...memory.prIssue, [event.pullRequest]: event.issue },
          prTitles: { ...memory.prTitles, [event.pullRequest]: event.title },
        },
      };
      const opened = lookup(memory.prTitles, event.pullRequest) === undefined;
      const developer = developerOf(next, event.author);
      const session = workSession(next, developer, event.issue, event.pullRequest, log, display);
      next = session.tree;
      if (session.id === null) {
        return next;
      }
      const linked = memory.prIssue[event.pullRequest] ?? event.issue;
      const sessionNode = lookup(next.nodes, session.id);
      /* Once its pull request opens, a session names both, so the tree matches the panels that
         count by PR. */
      if (
        sessionNode !== undefined &&
        linked !== null &&
        sessionNode.name.startsWith(`issue #${linked}`)
      ) {
        next = withNode(next, {
          ...sessionNode,
          name: `issue #${linked} → #${event.pullRequest} ${event.title}`,
        });
      }
      if (opened) {
        const writer = Object.values(next.nodes)
          .filter(
            node =>
              node.kind === 'agent' &&
              node.ended === null &&
              sessionOf(next, node.id) === session.id,
          )
          .sort((a, b) => b.started - a.started)
          .at(0);
        next = step(
          next,
          writer?.id ?? session.id,
          'push',
          `opened pull request #${event.pullRequest}`,
          'done',
          log,
          display,
        );
      }
      if (event.merged && memory.merged[event.pullRequest] !== true) {
        next = step(
          next,
          session.id,
          'merge',
          `merged #${event.pullRequest}`,
          'done',
          log,
          display,
        );
        next = endReviews(
          end(next, session.id, 'done', 'merged', log, display),
          event.pullRequest,
          'merged',
          log,
          display,
        );
      } else if (event.leftOpen && lookup(next.nodes, session.id)?.ended === null) {
        next = end(next, session.id, 'done', 'left for a person', log, display);
        next = endReviews(next, event.pullRequest, 'left for a person', log, display);
      }
      return next;
    }
    case 'review.posted': {
      const reviewer = runningAgent(tree, 'pr-reviewer', event.pullRequest);
      const comments = event.comments?.length ?? event.findings.length;
      const text = `review posted on #${event.pullRequest}: ${
        VerdictText[event.verdict] ?? event.verdict
      }${comments === 0 ? '' : ` · ${plural(comments, 'comment')}`}`;
      if (reviewer !== undefined) {
        return step(
          tree,
          reviewer.id,
          'review',
          text,
          event.verdict === 'REQUEST_CHANGES' ? 'failed' : 'done',
          log,
          display,
        );
      }
      const developer = developerOf(
        tree,
        event.reviewerKind === 'teammate' ? event.reviewer : null,
      );
      const session = workSession(tree, developer, null, event.pullRequest, log, display);
      return session.id === null
        ? session.tree
        : step(session.tree, session.id, 'review', text, 'done', log, display);
    }
    case 'rule.read':
      return addRules(
        tree,
        event.agentId,
        { [topicOf(event.rule)]: 1 },
        { [topicOf(event.rule)]: [event.rule] },
        display,
      );
  }
};

/**
 * Ends every developer's review session on a pull request that has merged or been left for a
 * person.
 */
const endReviews = (
  tree: WorkTree,
  pullRequest: number,
  summary: string,
  log: number,
  display: number,
): WorkTree =>
  Object.entries(tree.derive.work)
    .filter(([key]) => key.endsWith(`:pr${pullRequest}`))
    .reduce((next, [, id]) => end(next, id, 'done', summary, log, display), tree);

/**
 * Names what an orchestrator does once its developer's first work arrives: run a fleet, or work by
 * hand.
 */
const labelRoot = (tree: WorkTree, developer: string): WorkTree => {
  const root = lookup(tree.nodes, `dev:${developer}`);
  // Unlabelled until the log shows which: an agent of theirs, or work by hand.
  const fleet = lookup(tree.derive.fleets, developer);
  const label = fleet === undefined ? null : fleet ? 'works the backlog' : 'works by hand';
  if (
    root === undefined ||
    label === null ||
    root.label === label ||
    (root.label !== null && !fleet)
  ) {
    return tree;
  }
  return withNode(tree, { ...root, label });
};

const renameWork = (
  tree: WorkTree,
  rename: (key: string, node: TreeNode) => null | string,
): WorkTree => {
  let next = tree;
  for (const [key, id] of Object.entries(tree.derive.work)) {
    const node = lookup(next.nodes, id);
    const name = node === undefined ? null : rename(key, node);
    if (node !== undefined && name !== null) {
      next = withNode(next, { ...node, name });
    }
  }
  return next;
};

/**
 * The work session a node sits in: its nearest ancestor that is a session but not an orchestrator.
 */
export const sessionOf = (tree: WorkTree, id: string): null | string => {
  let node: TreeNode | undefined = tree.nodes[id];
  while (node !== undefined) {
    if (node.kind === 'session' && node.parent !== null) {
      return node.id;
    }
    node = node.parent === null ? undefined : tree.nodes[node.parent];
  }
  return null;
};

/**
 * Whether a node or anything under it is still at work.
 */
export const busy = (tree: WorkTree, id: string): boolean => {
  const node = lookup(tree.nodes, id);
  if (node === undefined) {
    return false;
  }
  if (
    node.ended === null &&
    (node.kind === 'agent' || node.kind === 'step') &&
    node.state !== 'held'
  ) {
    return node.state === 'running' || node.state === 'retrying';
  }
  return node.children.some(child => busy(tree, child));
};

/**
 * Returns the state a node shows. A log with node events says it outright; in a derived tree an
 * open session or skill is running while something under it runs, and waiting otherwise.
 */
export const shownState = (tree: WorkTree, node: TreeNode): ShownState => {
  if (node.ended !== null || node.kind === 'agent' || node.kind === 'step') {
    return node.state;
  }
  if (tree.finished !== null) {
    return 'done';
  }
  if (busy(tree, node.id)) {
    return 'running';
  }
  if (waiting(tree, node.id)) {
    return 'held';
  }
  return tree.native && node.state !== 'running' && node.state !== 'held' ? node.state : 'idle';
};

/**
 * A node's state as the tree marks it: a parent with nothing running or held under it is idle.
 */
export type ShownState = 'idle' | NodeState;

/**
 * Returns whether anything under a node is held, such as a write waiting on its rules or a
 * question waiting on a person.
 */
export const waiting = (tree: WorkTree, id: string): boolean => {
  const node = lookup(tree.nodes, id);
  if (node === undefined) {
    return false;
  }
  if (
    node.ended === null &&
    (node.state === 'held' || (tree.native && node.state === 'retrying')) &&
    (tree.native || node.kind === 'agent' || node.kind === 'step')
  ) {
    return true;
  }
  return node.children.some(child => waiting(tree, child));
};

/**
 * The last display second anything in a subtree started, changed or ended.
 */
export const lastTouched = (tree: WorkTree, id: string): number => {
  const node = lookup(tree.nodes, id);
  if (node === undefined) {
    return Number.NEGATIVE_INFINITY;
  }
  return node.children.reduce(
    (latest, child) => Math.max(latest, lastTouched(tree, child)),
    node.touched,
  );
};

/**
 * Counts what a subtree holds, for the one line a folded subtree shows.
 */
export const agentCount = (tree: WorkTree, id: string): number => {
  const node = lookup(tree.nodes, id);
  if (node === undefined) {
    return 0;
  }
  return (
    (node.kind === 'agent' ? 1 : 0) +
    node.children.reduce((sum, child) => sum + agentCount(tree, child), 0)
  );
};

/**
 * Returns how many agents a guardrail holds now, at the write gate or at a stop.
 */
export const heldAgents = ({ nodes }: WorkTree): number =>
  Object.values(nodes).filter(({ ended, kind, state }) => {
    switch (kind) {
      case 'agent':
        switch (state) {
          case 'done':
          case 'failed':
          case 'queued':
          case 'retrying':
          case 'running':
            return false;
          case 'held':
            return ended === null;
        }
      case 'session':
      case 'skill':
      case 'step':
        return false;
    }
  }).length;

/**
 * How many agents a developer has running now.
 */
export const runningAgents = (tree: WorkTree, developer: null | string): number =>
  Object.values(tree.nodes).filter(
    node =>
      node.kind === 'agent' &&
      node.ended === null &&
      (developer === null || node.developer === developer) &&
      node.state !== 'held',
  ).length;

/**
 * Tells whether a node is a live session itself, which is named for its developer and not its work.
 */
export const isLiveSession = (tree: WorkTree, id: null | string): boolean => {
  const node = id === null ? undefined : lookup(tree.nodes, id);
  return node?.parent === null && node.name.endsWith('orchestrator');
};

/**
 * Returns whose commit an agent's writes go into: the session it works for, or its own where a pull
 * request skill launched it, as each fix on a pull request is a commit of its own.
 */
export const changeOwnerOf = (tree: WorkTree, agentId: string): string => {
  const ownerAt = (id: null | string): string => {
    const node = id === null ? undefined : lookup(tree.nodes, id);
    switch (node?.kind) {
      case 'agent':
      case 'step':
        return ownerAt(node.parent);
      case 'session':
        return node.id;
      case 'skill':
        // A live session commits all that its agents write, whichever of its skills launched them.
        return node.name.startsWith('pr-') && !isLiveSession(tree, node.parent)
          ? agentId
          : ownerAt(node.parent);
      case undefined:
        return agentId;
    }
  };
  return ownerAt(agentId);
};

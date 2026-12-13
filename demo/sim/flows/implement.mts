import type { WorkSpec } from '../scenario.mts';
import type { Handle, Process } from '../scheduler.mts';
import type { IssueState, Origin, PrState, Sim } from '../state.mts';
import type { DeveloperId, Option, WorkOption } from '../types.mts';

import { WriteFindings } from '../catalogue.mts';
import { IssueExcerpts } from '../excerpts.mts';
import { until, wait } from '../scheduler.mts';

import {
  agent,
  baseName,
  commit,
  counted,
  finding,
  labelOf,
  progress,
  push,
  pushChecks,
  readRules,
  say,
  stopChecks,
  writeFile,
} from './common.mts';
import {
  branchOf,
  isSpec,
  planIssue,
  PlanningSkill,
  planPageOf,
  settlePlanPage,
  writePlanPage,
} from './plan.mts';

/**
 * Defines the topics a source file's rules come under, error handling first: the write gate holds
 * a source file on one of these and a spec on testing, as each path selects its rules.
 */
const SourceTopics = ['Error Handling', 'TypeScript', 'Code Organization', 'Architecture'];

/**
 * Returns the topic the write gate holds a source file on: the issue's source topics in turn.
 */
const gateTopicOf = (topics: readonly string[], index: number): string => {
  const source = SourceTopics.filter(topic => topics.includes(topic));
  return source.at(index % Math.max(1, source.length)) ?? 'TypeScript';
};

const issueList = (numbers: readonly number[]): string =>
  numbers.map(number => `#${String(number)}`).join(', ');

/**
 * Describes what a stacked pull request waits for: the one below it, or the session opening it.
 */
interface Below {
  issue: IssueState;
  /**
   * The session working on the issue, or null where its pull request is already open.
   */
  session: Handle | null;
}

/**
 * Returns an open pull request as what another can stack on.
 */
const belowOf = (sim: Sim, pr: PrState): Below | null => {
  const issue = pr.issue === null ? undefined : sim.issues.get(pr.issue);
  return issue === undefined ? null : { issue, session: null };
};

/**
 * Returns the developer's newest work, as what one more would stack on: an issue under way, or an
 * open pull request.
 */
const newestOf = (sim: Sim, developer: DeveloperId): Below | null => {
  const underWay = [...sim.issueSessions]
    .filter(([, session]) => !session.done)
    .flatMap(([number, session]) => {
      const issue = sim.issues.get(number);
      return issue?.owner === developer ? [{ issue, session }] : [];
    })
    .at(-1);
  if (underWay !== undefined) {
    return underWay;
  }
  let newest: Below | null = null;
  for (const pr of sim.prs.values()) {
    switch (pr.state) {
      case 'closed':
      case 'merged':
        break;
      case 'open':
        if (pr.author === developer) {
          newest = belowOf(sim, pr) ?? newest;
        }
    }
  }
  return newest;
};

/**
 * Starts the skill that picks the issues of an unattended run, and returns its node.
 */
function* pickFromBacklog(
  sim: Sim,
  developer: DeveloperId,
  numbers: readonly number[],
  parent: string,
): Generator<ReturnType<typeof wait>, string, void> {
  const skill = sim.startNode({
    developer,
    kind: 'skill',
    label: `picks ${counted(numbers.length, 'issue')}`,
    name: 'backlog-working',
    parent,
  });
  sim.nodeState(skill, 'running');
  yield wait(sim.rng.around(sim.pace.read));
  sim.nodeStep(skill, 'note', `${counted(numbers.length, 'issue')} picked: ${issueList(numbers)}`);
  sim.decide('Which ready issues does the backlog take next?', issueList(numbers));
  return skill;
}

/**
 * Works a set of issues, each planned first and then carried out in a session of its own under its
 * developer's.
 */
export function* workIssues(
  sim: Sim,
  developer: DeveloperId,
  numbers: readonly number[],
  options: readonly (Option | WorkOption)[],
  origin: Origin,
  from: 'backlog' | 'request',
  on: null | number = null,
): Process {
  const root = origin.under ?? sim.developer(developer).root;
  const action = `work on ${issueList(numbers)}`;
  for (const number of numbers) {
    const issue = sim.issues.get(number);
    if (issue !== undefined) {
      issue.owner = developer;
    }
  }
  const backlog: { node: null | string } = { node: null };
  switch (from) {
    case 'backlog':
      backlog.node = yield* pickFromBacklog(sim, developer, numbers, root);
      break;
    case 'request':
      break;
  }
  const handles: Handle[] = [];
  const stacks = options.includes('stack');
  let below =
    on === null
      ? stacks && numbers.length === 1
        ? newestOf(sim, developer)
        : null
      : belowOf(sim, sim.pr(on));
  for (const [index, number] of numbers.entries()) {
    const issue = sim.issues.get(number);
    if (issue === undefined) {
      continue;
    }
    const handle = sim.spawn(
      issueSession(sim, {
        action,
        below,
        delay: index * 1.6,
        developer,
        issue,
        options,
        parent: backlog.node ?? root,
      }),
    );
    handles.push(handle);
    sim.issueSessions.set(number, handle);
    below = stacks ? { issue, session: handle } : null;
  }
  yield until(() => handles.every(handle => handle.done));
  if (backlog.node !== null) {
    const opened = numbers.filter(number => sim.issues.get(number)?.pr !== null).length;
    sim.endNode(backlog.node, 'done', `${counted(opened, 'PR')} opened`);
  }
}

interface SessionPlan {
  /**
   * The request it belongs to, which is not under way while all it does is wait on a plan.
   */
  action: string;
  below: Below | null;
  delay: number;
  developer: DeveloperId;
  issue: IssueState;
  options: readonly (Option | WorkOption)[];
  parent: string;
}

/**
 * Waits until there is a pull request to stack on, or none is coming.
 */
function* openBelow(below: Below): Process {
  yield until(() => below.issue.pr !== null || below.session?.done === true);
}

/**
 * Describes the pieces of a change one writer takes, and the agent it is.
 */
interface Writer {
  files: readonly string[];
  topics: readonly string[];
  type: 'planned-code-writer' | 'test-writer';
}

const WriterWork = {
  'planned-code-writer': 'Write the code',
  'test-writer': 'Write the specs',
} as const satisfies Record<Writer['type'], string>;

/**
 * Has one agent write its files of a change. What it leaves owing is its session's.
 */
function* write(
  sim: Sim,
  { developer, issue }: SessionPlan,
  session: string,
  { files, topics, type }: Writer,
): Process {
  yield* agent(
    sim,
    {
      description: `${WriterWork[type]} for #${String(issue.number)}: ${issue.short}`,
      developer,
      issue: issue.number,
      label: labelOf(`#${String(issue.number)}`, files),
      model: 'sonnet',
      parent: session,
      pr: null,
      skill: PlanningSkill,
      station: 'implement',
      type,
    },
    function* body(id) {
      sim.guards.join(id, session);
      const steps = files.length + 2;
      progress(sim, id, 'reading the plan', 1, steps);
      say(sim, id, `${WriterWork[type]}: ${files.map(baseName).join(', ')}`);
      const first = topics.at(0);
      if (first !== undefined) {
        yield* readRules(sim, id, first, 2);
      }
      let fixed = 0;
      for (const [index, file] of files.entries()) {
        progress(sim, id, `writing ${baseName(file)}`, index + 2, steps);
        const topic = isSpec(file) ? 'Testing' : gateTopicOf(topics, index);
        yield* writeFile(sim, id, null, file, {
          change: IssueExcerpts[issue.key ?? '']?.[file],
          gate: index === 0 || sim.rng.chance(0.6) ? topic : null,
          tool: isSpec(file) ? 'Write' : 'Edit',
        });
        const slip = WriteFindings.at(0);
        if (slip !== undefined && sim.rng.chance(0.3)) {
          yield* finding(sim, id, null, file, slip);
          fixed += 1;
        }
      }
      fixed += yield* stopChecks(sim, id, null, files, sim.rng.int(0, 1));
      progress(sim, id, 'written', steps, steps);
      return `${counted(files.length, 'file')} written · ${counted(fixed, 'problem')} fixed`;
    },
  );
}

/**
 * Carries an approved plan out in the developer's own session: the writers side by side, the doc
 * blocks they left owing, the checks at the end of the turn with a fixer for what they hand back,
 * and the commit.
 */
function* carryOut(sim: Sim, plan: SessionPlan, work: WorkSpec, session: string): Process {
  const { developer, issue } = plan;
  const writers: Writer[] = [
    {
      files: work.files.filter(file => !isSpec(file)),
      topics: work.topics,
      type: 'planned-code-writer',
    },
    { files: work.files.filter(isSpec), topics: ['Testing'], type: 'test-writer' },
  ];
  sim.nodeStep(session, 'note', 'plan approved: starts the writers');
  const started = writers
    .filter(({ files }) => files.length > 0)
    .map(writer => sim.spawn(write(sim, plan, session, writer)));
  yield until(() => started.every(({ done }) => done));
  sim.nodeStep(session, 'note', 'reads the diff the writers left');
  yield* sim.guards.sweep(session);
  yield* stopChecks(sim, session, null, work.files, sim.rng.int(1, 2), {
    plant: developer === sim.presenter && sim.once('planted-stop'),
    repair: (shape, file) =>
      agent(
        sim,
        {
          description: `Fix ${baseName(file)}: ${shape.message}`,
          developer,
          issue: issue.number,
          label: labelOf(`#${String(issue.number)}`, [file]),
          model: 'sonnet',
          parent: session,
          pr: null,
          skill: PlanningSkill,
          station: 'fix',
          type: 'code-fixer',
        },
        function* body(id) {
          progress(sim, id, `fixing ${baseName(file)}`, 1, 2);
          yield wait(sim.rng.around(sim.pace.fix));
          progress(sim, id, 'fixed', 2, 2);
          return '1 finding fixed';
        },
      ),
    scope: 'turn',
  });
  yield* commit(sim, session, null, work.files, sim.rng.chance(0.3));
}

/**
 * Opens a session of its own for an issue, under its developer's.
 */
const startSession = (sim: Sim, { developer, issue, parent }: SessionPlan): string => {
  const session = sim.startNode({
    developer,
    kind: 'session',
    label: branchOf(issue, issue.work),
    model: 'sonnet',
    name: `#${String(issue.number)} ${issue.short}`,
    parent,
  });
  sim.nodeState(session, 'running');
  sim.emit('sessions', { kind: 'session.state', name: issue.short, session, state: 'working' });
  return session;
};

/**
 * Says who writes what, as the work starts.
 */
const tellStart = (sim: Sim, { developer, issue }: SessionPlan): void => {
  sim.tell(
    developer,
    `On it. planned-code-writer takes the code for #${String(issue.number)}, and test-writer the ` +
      'specs, at the same time.',
  );
};

/**
 * Plans an issue on a draft pull request: the plan is written as a page, changed there as its
 * developer says, and built on the same branch once they call it settled. Nothing is reviewed until
 * the code is in.
 */
function* planOnPr(sim: Sim, plan: SessionPlan, work: WorkSpec): Process {
  const { developer, issue } = plan;
  const session = startSession(sim, plan);
  yield* writePlanPage(sim, { developer, issue, session, work });
  yield* commit(sim, session, null, [planPageOf(work)], false);
  const pr = openPr(sim, { ...plan, options: [...plan.options, 'draft'] }, session, {
    busy: true,
    files: [planPageOf(work)],
    isPlanOnly: true,
    title: `docs(plans): plan the ${issue.short.toLowerCase()}`,
  });
  const name = `#${String(pr.number)}`;
  yield* push(sim, session, pr, `${pr.branch}, opening ${name} with the plan`, { session });
  sim.nodeState(session, 'running', `${name} open, plan only`);
  sim.tell(
    developer,
    `Opened ${name} as a draft that holds only the plan for #${String(issue.number)}: ` +
      `${planPageOf(work)}. Say what to change, or say it is settled.`,
  );
  const asked = yield* settlePlanPage(sim, {
    action: plan.action,
    developer,
    issue,
    pr,
    session,
    work,
  });
  if (asked === null) {
    sim.mergesToCome.delete(issue.number);
    sim.tell(developer, `I've stopped. ${name} stays a draft with the plan on it.`);
    return;
  }
  const settled: SessionPlan = { ...plan, options: [...new Set([...plan.options, ...asked])] };
  tellStart(sim, settled);
  yield* carryOut(sim, settled, work, session);
  yield* pushChecks(sim, session, pr.number, work.files, sim.rng.chance(0.3));
  pr.files = [...work.files];
  pr.follow = new Set(followUpsOf(settled.options));
  pr.title = work.title;
  yield* push(sim, session, pr, `the code, onto the plan in ${name}`, { session });
  pr.busy = false;
  pr.isPlanOnly = false;
  sim.emitPr(pr);
  sim.tell(developer, `The code is on ${name} now, under the plan it was built from.`);
}

function* issueSession(sim: Sim, plan: SessionPlan): Process {
  const { action, below, delay, developer, issue, options, parent } = plan;
  yield wait(delay);
  const { work } = issue;
  const name = `#${String(issue.number)}`;
  if (work === null) {
    sim.tell(developer, `${name} needs a design before anyone builds it.`);
    return;
  }
  if (options.includes('mergeWhenReady')) {
    sim.mergesToCome.set(issue.number, developer);
  }
  if (options.includes('planOnPr')) {
    yield* planOnPr(sim, plan, work);
    return;
  }
  const asked = yield* planIssue(sim, {
    action,
    base: below === null ? 'main' : branchOf(below.issue, below.issue.work),
    developer,
    isPutToDeveloper: options.includes('planFirst'),
    issue,
    parent,
    work,
  });
  if (asked === null) {
    sim.freeIssue(issue.number);
    sim.mergesToCome.delete(issue.number);
    sim.tell(developer, `I've stopped. ${name} is free again, and nothing was written.`);
    return;
  }
  const settled: SessionPlan = { ...plan, options: [...new Set([...options, ...asked])] };
  if (asked.includes('mergeWhenReady')) {
    sim.mergesToCome.set(issue.number, developer);
  }
  if (below !== null) {
    yield* openBelow(below);
  }
  const session = startSession(sim, plan);
  tellStart(sim, settled);
  yield* carryOut(sim, settled, work, session);
  yield* pushChecks(sim, session, null, work.files, sim.rng.chance(0.3));
  sim.tell(
    developer,
    `The change for ${name} is committed and its checks pass. Opening the ${
      settled.options.includes('draft') ? 'draft ' : ''
    }pull request.`,
  );
  const pr = openPr(sim, settled, session);
  yield* push(sim, session, pr, `${pr.branch}, opening #${String(pr.number)}`, { session });
  sim.nodeState(session, 'running', `#${String(pr.number)} open`);
  sim.caption(
    `${sim.nameOf(developer)}'s session opened #${String(pr.number)} for "${issue.short}"`,
    'good',
    developer,
  );
}

const followUpsOf = (options: SessionPlan['options']) =>
  options.flatMap(option => {
    switch (option) {
      case 'addressFeedback':
      case 'fixCi':
      case 'mergeWhenReady':
      case 'refuteFindings':
      case 'selfReview':
        return [option];
      case 'draft':
      case 'planFirst':
      case 'planOnPr':
      case 'stack':
        return [];
    }
  });

const openPr = (
  sim: Sim,
  { below, developer, issue, options }: SessionPlan,
  session: string,
  shown: Partial<Pick<PrState, 'busy' | 'files' | 'isPlanOnly' | 'title'>> = {},
): PrState => {
  const work = issue.work;
  const number = sim.nextPrNumber();
  const pr: PrState = {
    approvedBy: new Set(),
    author: developer,
    branch: branchOf(issue, work),
    busy: false,
    changesBy: new Set(),
    checks: 'none',
    ci: null,
    commented: false,
    conflict: false,
    conflictCount: 0,
    conflictFiles: [],
    declinedSelfReview: false,
    draft: options.includes('draft'),
    files: work?.files ?? [],
    firstReview: null,
    follow: new Set(followUpsOf(options)),
    head: sim.rng.sha(),
    holdUntil: 0,
    home: session,
    homeIsSession: true,
    isPlanOnly: false,
    issue: issue.number,
    number,
    openedAt: sim.now,
    planted: work?.planted === undefined ? [] : [work.planted],
    reviewedHeads: new Map(),
    reviewing: new Set(),
    selfReviewed: false,
    short: issue.short,
    stackedOn: below?.issue.pr ?? null,
    state: 'open',
    threads: [],
    title: work?.title ?? issue.title,
    ...shown,
  };
  if (!sim.mergesToCome.delete(issue.number)) {
    // A merge asked for with the issue has been called off since.
    pr.follow.delete('mergeWhenReady');
  }
  sim.prs.set(number, pr);
  issue.pr = number;
  sim.emitIssue(issue);
  sim.emitPr(pr);
  sim.prStage(pr, 'open', 'done', `Opened #${String(number)}`, 'agent');
  return pr;
};

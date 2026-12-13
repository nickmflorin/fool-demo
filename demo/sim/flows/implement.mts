import type { WorkSpec } from '../scenario.mts';
import type { Handle, Process } from '../scheduler.mts';
import type { IssueState, Origin, PrState, Sim } from '../state.mts';
import type { DeveloperId, Option, WorkOption } from '../types.mts';

import { WriteFindings } from '../catalogue.mts';
import { WorkPlans } from '../plans.mts';
import { until, wait } from '../scheduler.mts';

import {
  agent,
  commit,
  counted,
  finding,
  progress,
  push,
  pushChecks,
  readRules,
  say,
  stopChecks,
  writeFile,
} from './common.mts';

/**
 * Defines the topics a source file's rules come under, error handling first: the write gate holds
 * a source file on one of these and a spec on testing, as each path selects its rules.
 */
const SourceTopics = ['Error Handling', 'TypeScript', 'Code Organization', 'Architecture'];

/**
 * Returns the topic the write gate holds a file on: testing for a spec, and for a source file the
 * issue's source topics in turn, by how many source files came before it.
 */
const gateTopicOf = (file: string, topics: readonly string[], sourceIndex: number): string => {
  if (file.includes('/tests/')) {
    return 'Testing';
  }
  const source = SourceTopics.filter(topic => topics.includes(topic));
  return source.at(sourceIndex % Math.max(1, source.length)) ?? 'TypeScript';
};

const issueList = (numbers: readonly number[]): string =>
  numbers.map(number => `#${String(number)}`).join(', ');

const SkillLabels = {
  'backlog-working': (numbers: readonly number[]): string =>
    `picks ${String(numbers.length)} issues`,
  'issues-implementing': (numbers: readonly number[]): string => `work on ${issueList(numbers)}`,
} as const satisfies Record<
  'backlog-working' | 'issues-implementing',
  (numbers: readonly number[]) => string
>;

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
 * Returns the developer's newest open pull request, as what one more would stack on.
 */
const newestOpenOf = (sim: Sim, developer: DeveloperId): Below | null => {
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
 * Works a set of issues: a skill node under the developer's orchestrator, and one session per
 * issue, each with an issue-implementer that writes the change and opens its pull request.
 */
export function* workIssues(
  sim: Sim,
  developer: DeveloperId,
  numbers: readonly number[],
  options: readonly (Option | WorkOption)[],
  origin: Origin,
  skill: 'backlog-working' | 'issues-implementing',
  on: null | number = null,
): Process {
  const root = origin.under ?? sim.developer(developer).root;
  const skillNode = sim.startNode({
    developer,
    kind: 'skill',
    label: SkillLabels[skill](numbers),
    name: skill,
    parent: root,
  });
  sim.nodeState(skillNode, 'running');
  for (const number of numbers) {
    const issue = sim.issues.get(number);
    if (issue !== undefined) {
      issue.owner = developer;
    }
  }
  switch (skill) {
    case 'backlog-working':
      yield wait(sim.rng.around(sim.pace.read));
      sim.nodeStep(
        skillNode,
        'note',
        `${String(numbers.length)} issues picked: ${issueList(numbers)}`,
      );
      sim.decide('Which ready issues does the backlog take next?', issueList(numbers));
      break;
    case 'issues-implementing':
      break;
  }
  const handles: Handle[] = [];
  const stacks = options.includes('stack');
  let below =
    on === null
      ? stacks && numbers.length === 1
        ? newestOpenOf(sim, developer)
        : null
      : belowOf(sim, sim.pr(on));
  for (const [index, number] of numbers.entries()) {
    const issue = sim.issues.get(number);
    if (issue === undefined) {
      continue;
    }
    const handle = sim.spawn(
      issueSession(sim, {
        below,
        delay: index * 1.6,
        developer,
        issue,
        options,
        parent: skillNode,
      }),
    );
    handles.push(handle);
    below = stacks ? { issue, session: handle } : null;
  }
  yield until(() => handles.every(handle => handle.done));
  const opened = numbers.filter(number => sim.issues.get(number)?.pr !== null).length;
  sim.endNode(skillNode, 'done', `${counted(opened, 'PR')} opened`);
}

interface SessionPlan {
  below: Below | null;
  delay: number;
  developer: DeveloperId;
  issue: IssueState;
  options: readonly (Option | WorkOption)[];
  parent: string;
}

/**
 * Writes the plan for an issue as a numbered list with how it will be tested, each change the
 * developer asked for as a step of its own.
 */
const planOf = (issue: IssueState, work: WorkSpec, changes: readonly string[]): string => {
  const plan = issue.key === null ? undefined : WorkPlans[issue.key];
  const steps = [
    ...(plan?.steps ?? work.files.map(file => `Change ${file}`)),
    ...changes.map(change => `As you asked: ${change}`),
  ];
  return [
    ...steps.map((step, index) => `${String(index + 1)}. ${step}`),
    ...(plan === undefined ? [] : [`Tested with: ${plan.testing}`]),
  ].join('\n');
};

/**
 * Puts the plan for an issue to the developer until they approve or drop it, revising it with each
 * change they ask for. Returns true where they approve.
 */
function* approvePlan(
  sim: Sim,
  agentId: string,
  { developer, issue, parent }: SessionPlan,
  work: WorkSpec,
): Generator<ReturnType<typeof until> | ReturnType<typeof wait>, boolean, void> {
  const changes: string[] = [];
  for (;;) {
    sim.tell(
      developer,
      `${changes.length === 0 ? 'Plan' : 'Revised plan'} for #${String(issue.number)}\n` +
        planOf(issue, work, changes) +
        '\nSay the word and I will start, or tell me what to change.',
    );
    sim.nodeState(agentId, 'held', 'waits for the plan to be approved');
    const answer = yield* sim.awaitPlan({ agentId, developer, issue: issue.number, under: parent });
    sim.nodeState(agentId, 'running');
    switch (answer.verdict) {
      case 'approved':
        sim.nodeStep(agentId, 'note', 'plan approved');
        sim.tell(developer, 'Thanks. Writing it now.');
        return true;
      case 'change':
        sim.nodeStep(agentId, 'note', `plan changed: ${answer.change}`);
        changes.push(answer.change);
        yield wait(sim.rng.around(sim.pace.read));
        break;
      case 'dropped':
        sim.nodeStep(agentId, 'note', 'plan not approved', 'failed');
        return false;
    }
  }
}

/**
 * Waits until there is a pull request to stack on, or none is coming.
 */
function* openBelow(below: Below): Process {
  yield until(() => below.issue.pr !== null || below.session?.done === true);
}

function* issueSession(sim: Sim, plan: SessionPlan): Process {
  if (plan.options.includes('mergeWhenReady')) {
    sim.mergesToCome.set(plan.issue.number, plan.developer);
  }
  yield wait(plan.delay);
  if (plan.below !== null) {
    yield* openBelow(plan.below);
  }
  const session = sim.startNode({
    developer: plan.developer,
    kind: 'session',
    label: 'background session',
    name: `#${String(plan.issue.number)} ${plan.issue.short}`,
    parent: plan.parent,
  });
  sim.nodeState(session, 'running');
  sim.emit('sessions', {
    kind: 'session.state',
    name: plan.issue.short,
    session,
    state: 'working',
  });
  const work = plan.issue.work;
  if (work === null) {
    sim.endNode(session, 'failed', 'the issue needs a design first');
    return;
  }
  const opened: { pr: null | PrState } = { pr: null };
  yield* agent(
    sim,
    {
      description: `Implement #${String(plan.issue.number)}: ${plan.issue.title}`,
      developer: plan.developer,
      issue: plan.issue.number,
      model: 'opus',
      parent: session,
      pr: null,
      skill: 'issues-implementing',
      station: 'implement',
      type: 'issue-implementer',
    },
    function* body(id) {
      const steps = work.files.length + 3;
      say(sim, id, `Reading #${String(plan.issue.number)}: ${plan.issue.title}`);
      progress(sim, id, 'reading the issue', 1, steps);
      yield wait(sim.rng.around(sim.pace.read));
      const first = work.topics.at(0);
      if (first !== undefined) {
        yield* readRules(sim, id, first, sim.rng.int(2, 3));
      }
      if (plan.options.includes('planFirst') && !(yield* approvePlan(sim, id, plan, work))) {
        return 'plan not approved';
      }
      say(sim, id, work.build);
      let fixed = 0;
      for (const [index, file] of work.files.entries()) {
        progress(sim, id, `writing ${file.split('/').pop() ?? file}`, index + 2, steps);
        const sourceIndex = work.files
          .slice(0, index)
          .filter(earlier => !earlier.includes('/tests/')).length;
        const topic = gateTopicOf(file, work.topics, sourceIndex);
        const held = sim.rng.chance(0.6) || (topic === 'Error Handling' && sourceIndex === 0);
        yield* writeFile(sim, id, null, file, {
          gate: held ? topic : null,
          tool: file.includes('/tests/') ? 'Write' : 'Edit',
        });
        if (sim.rng.chance(0.3)) {
          const slip = WriteFindings.at(0);
          if (slip !== undefined) {
            yield* finding(sim, id, null, file, slip);
            fixed += 1;
          }
        }
      }
      progress(sim, id, 'running the checks', steps - 1, steps);
      fixed += yield* stopChecks(sim, id, null, work.files, sim.rng.int(1, 3), {
        plant: plan.developer === sim.presenter && sim.once('planted-stop'),
      });
      fixed += yield* commit(sim, id, null, work.files, sim.rng.chance(0.3));
      fixed += yield* pushChecks(sim, id, null, work.files, sim.rng.chance(0.3));
      sim.tell(
        plan.developer,
        `The change for #${String(plan.issue.number)} is written and the checks pass. Opening the ${
          plan.options.includes('draft') ? 'draft ' : ''
        }pull request.`,
      );
      const pr = openPr(sim, plan, session);
      opened.pr = pr;
      say(sim, id, `Opened #${String(pr.number)}: ${pr.title}`);
      yield* push(sim, id, pr, `${pr.branch}, opening #${String(pr.number)}`, { session });
      progress(sim, id, 'pull request opened', steps, steps);
      return `1 PR opened · ${String(fixed)} problems fixed`;
    },
  );
  if (opened.pr === null) {
    sim.freeIssue(plan.issue.number);
    sim.mergesToCome.delete(plan.issue.number);
    sim.endNode(session, 'done', 'stopped before any code was written');
    sim.tell(
      plan.developer,
      `I've stopped. #${String(plan.issue.number)} is free again, and nothing was written.`,
    );
  } else {
    sim.nodeState(session, 'running', `#${String(opened.pr.number)} open`);
    sim.guards.turnEnds(session);
    sim.caption(
      `${sim.nameOf(plan.developer)}'s agent opened #${String(opened.pr.number)} ` +
        `for "${plan.issue.short}"`,
      'good',
      plan.developer,
    );
  }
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
      case 'stack':
        return [];
    }
  });

const openPr = (
  sim: Sim,
  { below, developer, issue, options }: SessionPlan,
  session: string,
): PrState => {
  const work = issue.work;
  const number = sim.nextPrNumber();
  const pr: PrState = {
    approvedBy: new Set(),
    author: developer,
    branch: `feat/${String(issue.number)}-${work?.slug ?? 'change'}`,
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

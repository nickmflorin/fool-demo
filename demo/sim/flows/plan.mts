import type { WorkSpec } from '../scenario.mts';
import type { Wait } from '../scheduler.mts';
import type { IssueState, PrState, Sim } from '../state.mts';
import type { DeveloperId, Option, WorkOption } from '../types.mts';

import { WorkPlans } from '../plans.mts';
import { wait } from '../scheduler.mts';

import {
  agent,
  baseName,
  commit,
  labelOf,
  progress,
  push,
  readRules,
  writeFile,
} from './common.mts';

/**
 * Defines the skill that plans an issue.
 */
export const PlanningSkill = 'issue-planning';

export interface PlanRequest {
  /**
   * The request the plan belongs to.
   */
  action: string;
  /**
   * The branch the work starts from.
   */
  base: string;
  developer: DeveloperId;
  /**
   * Whether the plan waits for its developer. One asked for "without waiting" is told, and the work
   * goes on.
   */
  isPutToDeveloper: boolean;
  issue: IssueState;
  /**
   * The node the skill runs under.
   */
  parent: string;
  work: WorkSpec;
}

export const branchOf = ({ number }: IssueState, work: null | WorkSpec): string =>
  `feat/${String(number)}-${work?.slug ?? 'change'}`;

export const isSpec = (file: string): boolean => file.includes('/tests/');

const AboutTests = /\b(?:tests?|specs?|cover|check)\b/i;

interface PlanLine {
  isChanged: boolean;
  text: string;
}

const asIs = (text: string): PlanLine => ({ isChanged: false, text });

/**
 * Writes the plan for an issue in the shape the planning skill gives it, with each change its
 * developer asked for where it belongs. The newest is marked as changed.
 */
const planOf = (
  { base, issue, work }: PlanRequest,
  changes: readonly string[],
): readonly PlanLine[] => {
  const plan = issue.key === null ? undefined : WorkPlans[issue.key];

  const lines = (files: readonly string[]): PlanLine[] =>
    files.map(file => asIs(`- ${file}: ${plan?.files[file] ?? 'what the issue asks for'}`));

  const added = (areTests: boolean): PlanLine[] =>
    changes.flatMap((change, index) =>
      AboutTests.test(change) === areTests
        ? [{ isChanged: index === changes.length - 1, text: `- (new) ${change}` }]
        : [],
    );

  const newest = changes.at(-1);
  const source = work.files.filter(file => !isSpec(file));
  const specs = work.files.filter(isSpec);
  const names = (files: readonly string[]): string => files.map(baseName).join(', ');
  return [
    asIs(`Plan for #${String(issue.number)}: ${issue.title}`),
    asIs(`(branch ${branchOf(issue, work)}, base ${base})`),
    ...(newest === undefined ? [] : [{ isChanged: true, text: `Changed: ${newest}` }]),
    asIs(`Change: ${plan?.change ?? work.build}`),
    asIs('Files'),
    ...lines(source),
    ...added(false),
    asIs('Tests'),
    ...lines(specs),
    ...added(true),
    asIs(`Out of scope: ${plan?.outOfScope ?? 'nothing noticed'}`),
    asIs('Agents'),
    asIs(`- planned-code-writer: ${names(source)}`),
    asIs(`- test-writer: ${names(specs)}, at the same time`),
    asIs('- prose-writer, through ai-sweeping-doc-debt: the doc blocks the code leaves owing'),
    asIs('- code-fixer: a finding handed back, if there is one'),
  ];
};

/**
 * Shows a developer the plan as it stands, and says what it waits for.
 */
const showPlan = (
  sim: Sim,
  skill: string,
  request: PlanRequest,
  changes: readonly string[],
): void => {
  sim.nodeStep(skill, 'note', changes.length === 0 ? 'plan written' : 'plan revised', 'done');
  sim.tellPlan(request.developer, {
    id: skill,
    issue: request.issue.number,
    lines: [
      ...planOf(request, changes),
      asIs(
        request.isPutToDeveloper
          ? 'Say what to change, or say proceed.'
          : 'Going straight on, as you asked.',
      ),
    ],
    revision: changes.length,
  });
};

/**
 * Plans an issue: reads it and the code it touches, writes the plan, and works in what its
 * developer changes until they say to proceed. Returns what they asked for with their approval, or
 * null where they drop it.
 */
export function* planIssue(
  sim: Sim,
  request: PlanRequest,
): Generator<Wait, null | readonly (Option | WorkOption)[], void> {
  const skill = sim.startNode({
    developer: request.developer,
    kind: 'skill',
    label: `#${String(request.issue.number)} ${request.issue.short}`,
    name: PlanningSkill,
    parent: request.parent,
  });
  sim.nodeState(skill, 'running');
  sim.nodeStep(skill, 'note', `reads #${String(request.issue.number)} and the code it touches`);
  yield wait(sim.rng.around(sim.pace.read));
  yield* readRules(sim, skill, 'Workflow', 1);
  if (!request.isPutToDeveloper) {
    showPlan(sim, skill, request, []);
    sim.endNode(skill, 'done', 'plan written');
    return [];
  }
  const changes: string[] = [];
  for (;;) {
    showPlan(sim, skill, request, changes);
    sim.nodeState(skill, 'held', 'the plan waits for its developer');
    const answer = yield* sim.awaitPlan({
      agentId: skill,
      developer: request.developer,
      issue: request.issue.number,
      under: request.action,
    });
    switch (answer.verdict) {
      case 'approved':
        sim.endNode(skill, 'done', 'plan approved');
        return answer.options ?? [];
      case 'change':
        sim.nodeState(skill, 'running', 'works the change in');
        sim.nodeStep(skill, 'note', `plan changed: ${answer.change}`);
        changes.push(answer.change);
        yield wait(sim.rng.around(sim.pace.read / 2));
        break;
      case 'dropped':
        sim.endNode(skill, 'done', 'plan dropped');
        return null;
    }
  }
}

/**
 * Defines the day a simulated run is on, as a plan's file name carries it.
 */
const PlanDate = 'Dec112026';

/**
 * Returns the page that holds the plan of a small issue.
 */
export const planPageOf = ({ slug }: WorkSpec): string =>
  `docs/engineering-journal/plans/${slug}-${PlanDate}.md`;

interface PlanPage {
  developer: DeveloperId;
  issue: IssueState;
  session: string;
  work: WorkSpec;
}

/**
 * Has the plan of an issue written as a page: the session settles what it decides, and the design
 * writer writes it. Returns the skill's node, which is open until the plan is settled.
 */
export function* writePlanPage(
  sim: Sim,
  { developer, issue, session, work }: PlanPage,
): Generator<Wait, string, void> {
  const name = `#${String(issue.number)}`;
  const page = planPageOf(work);
  const skill = sim.startNode({
    developer,
    kind: 'skill',
    label: `${name} ${issue.short}`,
    name: 'docs-writing-plan',
    parent: session,
  });
  sim.nodeState(skill, 'running');
  sim.nodeStep(skill, 'note', `reads ${name} and the code it touches`);
  yield wait(sim.rng.around(sim.pace.read));
  yield* agent(
    sim,
    {
      description: `Write the plan for ${name}: ${issue.short}`,
      developer,
      issue: issue.number,
      label: labelOf(name, [page]),
      model: 'opus',
      parent: skill,
      pr: null,
      skill: 'docs-writing-plan',
      station: 'implement',
      type: 'design-writer',
    },
    function* body(id) {
      sim.guards.join(id, session);
      progress(sim, id, 'reading the decisions', 1, 3);
      yield* readRules(sim, id, 'Documentation', 1);
      progress(sim, id, `writing ${baseName(page)}`, 2, 3);
      yield* writeFile(sim, id, null, page, {
        gate: 'Documentation',
        pace: 'fix',
        tool: 'Write',
      });
      progress(sim, id, 'plan written', 3, 3);
      return '1 page written';
    },
  );
  sim.nodeStep(skill, 'note', 'plan written', 'done');
  return skill;
}

/**
 * Writes the page as its developer is shown it, by the headings the repository's plans have. Each
 * change is where it belongs and in the amendment log, the newest marked as changed.
 */
const pageLinesOf = (
  { issue, pr, work }: Pick<PlanPage, 'issue' | 'work'> & { pr: PrState },
  changes: readonly string[],
): PlanLine[] => {
  const plan = issue.key === null ? undefined : WorkPlans[issue.key];

  const added = (pattern: string, areTests: boolean | null): PlanLine[] =>
    changes.flatMap((change, index) =>
      areTests === null || AboutTests.test(change) === areTests
        ? [{ isChanged: index === changes.length - 1, text: `${pattern}${change}` }]
        : [],
    );

  const lines = (files: readonly string[]): PlanLine[] =>
    files.map(file => asIs(`- ${file}: ${plan?.files[file] ?? 'what the issue asks for'}`));
  return [
    asIs(`Plan for #${String(issue.number)}: ${issue.title}`),
    asIs(`(${planPageOf(work)}, on draft #${String(pr.number)})`),
    asIs(`Goal: ${plan?.change ?? work.build}`),
    asIs('Design'),
    ...lines(work.files.filter(file => !isSpec(file))),
    ...added('- (new) ', false),
    asIs('Done When'),
    ...lines(work.files.filter(isSpec)),
    ...added('- (new) ', true),
    asIs(`Out of scope: ${plan?.outOfScope ?? 'nothing noticed'}`),
    asIs('Amendment Log'),
    ...(changes.length === 0 ? [asIs('- none yet')] : added(`- ${PlanDate}: `, null)),
    asIs('Say what to change, or say it is settled.'),
  ];
};

/**
 * Waits on a draft pull request that holds a plan until its developer calls the plan settled,
 * changing the page with each thing they say. Returns what they asked for with that, or null where
 * they drop it.
 */
export function* settlePlanPage(
  sim: Sim,
  {
    action,
    developer,
    issue,
    pr,
    session,
    skill: planning,
    work,
  }: PlanPage & { action: string; pr: PrState; skill: string },
): Generator<Wait, null | readonly (Option | WorkOption)[], void> {
  const page = planPageOf(work);
  const changes: string[] = [];

  const show = (): void => {
    sim.tellPlan(developer, {
      id: planning,
      issue: issue.number,
      lines: pageLinesOf({ issue, pr, work }, changes),
      revision: changes.length,
    });
  };

  show();
  for (;;) {
    sim.nodeState(planning, 'held', 'the plan waits for its developer');
    sim.nodeState(session, 'held', 'the plan waits for its developer');
    const answer = yield* sim.awaitPlan({
      agentId: session,
      developer,
      issue: issue.number,
      under: action,
    });
    sim.nodeState(session, 'running');
    switch (answer.verdict) {
      case 'approved':
        sim.endNode(planning, 'done', 'plan settled');
        sim.nodeStep(session, 'note', 'plan settled', 'done');
        return answer.options ?? [];
      case 'change': {
        const skill = sim.startNode({
          developer,
          kind: 'skill',
          label: labelOf(`#${String(pr.number)}`, [page]),
          name: 'docs-revising-plan',
          parent: session,
        });
        sim.nodeState(skill, 'running');
        sim.nodeStep(skill, 'note', `plan changed: ${answer.change}`);
        yield* writeFile(sim, session, pr.number, page, {
          change: [`+- ${PlanDate}: ${answer.change}`],
          gate: null,
          pace: 'fix',
          tool: 'Edit',
        });
        yield* commit(sim, session, pr.number, [page], false);
        yield* push(sim, session, pr, `the plan as changed, on #${String(pr.number)}`, { session });
        sim.endNode(skill, 'done', 'plan amended');
        changes.push(answer.change);
        show();
        break;
      }
      case 'dropped':
        sim.endNode(planning, 'done', 'plan dropped');
        return null;
    }
  }
}

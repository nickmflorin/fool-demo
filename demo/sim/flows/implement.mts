import type { Handle, Process } from '../scheduler.mts';
import type { IssueState, Origin, PrState, Sim } from '../state.mts';
import type { DeveloperId, Option } from '../types.mts';

import { WriteFindings } from '../catalogue.mts';
import { until, wait } from '../scheduler.mts';

import {
  agent,
  commit,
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
 * Works a set of issues: a skill node under the developer's orchestrator, and one session per
 * issue, each with an issue-implementer that writes the change and opens its pull request.
 */
export function* workIssues(
  sim: Sim,
  developer: DeveloperId,
  numbers: readonly number[],
  options: readonly Option[],
  origin: Origin,
  skill: 'backlog-working' | 'issues-implementing',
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
  for (const [index, number] of numbers.entries()) {
    const issue = sim.issues.get(number);
    if (issue === undefined) {
      continue;
    }
    handles.push(sim.spawn(issueSession(sim, developer, issue, options, skillNode, index * 1.6)));
  }
  yield until(() => handles.every(handle => handle.done));
  const opened = numbers.filter(number => sim.issues.get(number)?.pr !== null).length;
  sim.endNode(skillNode, 'done', `${String(opened)} PRs opened`);
}

function* issueSession(
  sim: Sim,
  developer: DeveloperId,
  issue: IssueState,
  options: readonly Option[],
  parent: string,
  delay: number,
): Process {
  yield wait(delay);
  const session = sim.startNode({
    developer,
    kind: 'session',
    label: 'background session',
    name: `#${String(issue.number)} ${issue.short}`,
    parent,
  });
  sim.nodeState(session, 'running');
  sim.emit('sessions', { kind: 'session.state', name: issue.short, session, state: 'working' });
  const work = issue.work;
  if (work === null) {
    sim.endNode(session, 'failed', 'the issue needs a design first');
    return;
  }
  const opened: { pr: null | PrState } = { pr: null };
  yield* agent(
    sim,
    {
      description: `Implement #${String(issue.number)}: ${issue.title}`,
      developer,
      issue: issue.number,
      model: 'opus',
      parent: session,
      pr: null,
      skill: 'issues-implementing',
      station: 'implement',
      type: 'issue-implementer',
    },
    function* body(id) {
      const steps = work.files.length + 3;
      say(sim, id, `Reading #${String(issue.number)}: ${issue.title}`);
      progress(sim, id, 'reading the issue', 1, steps);
      yield wait(sim.rng.around(sim.pace.read));
      const first = work.topics.at(0);
      if (first !== undefined) {
        yield* readRules(sim, id, first, sim.rng.int(2, 3));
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
        plant: developer === sim.seed.developers.at(0)?.id && sim.once('planted-stop'),
      });
      fixed += yield* commit(sim, id, null, work.files, sim.rng.chance(0.3));
      fixed += yield* pushChecks(sim, id, null, work.files, sim.rng.chance(0.3));
      const pr = openPr(sim, developer, issue, options, session);
      opened.pr = pr;
      say(sim, id, `Opened #${String(pr.number)}: ${pr.title}`);
      yield* push(sim, id, pr, `${pr.branch}, opening #${String(pr.number)}`, { session });
      progress(sim, id, 'pull request opened', steps, steps);
      return `1 PR opened · ${String(fixed)} problems fixed`;
    },
  );
  if (opened.pr !== null) {
    sim.nodeState(session, 'running', `#${String(opened.pr.number)} open`);
    sim.caption(
      `${sim.nameOf(developer)}'s agent opened #${String(opened.pr.number)} for "${issue.short}"`,
      'good',
      developer,
    );
  }
}

const openPr = (
  sim: Sim,
  developer: DeveloperId,
  issue: IssueState,
  options: readonly Option[],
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
    files: work?.files ?? [],
    firstReview: null,
    follow: new Set(options),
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
    stackedOn: null,
    state: 'open',
    threads: [],
    title: `feat: ${issue.title.charAt(0).toLowerCase()}${issue.title.slice(1)}`,
  };
  sim.prs.set(number, pr);
  issue.pr = number;
  sim.emitIssue(issue);
  sim.prStage(pr, 'open', 'done', `Opened #${String(number)}`, 'agent');
  return pr;
};

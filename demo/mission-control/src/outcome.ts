import type { ReviewCard } from './activity.ts';
import type { AgentRow, BoardState, PullRequestRow } from './state.ts';

import { isFixed } from './activity.ts';
import { lookup } from './lookup.ts';

/**
 * Describes what a pull request went through, from the issue to the merge.
 */
export interface PullOutcome {
  answered: { declined: number; fixed: number };
  author: string;
  ci: { failed: number; fixed: number; runs: number };
  merged: boolean;
  number: number;
  rebased: null | string;
  /**
   * The comments of the author's own review, or null where they left none.
   */
  selfReview: null | number;
  /**
   * The rounds of review other people gave it, the comments they left and whether they approved.
   */
  teammates: null | { approved: boolean; comments: number; rounds: number };
  title: string;
  /**
   * The run-clock seconds from the first agent on it to its merge.
   */
  took: null | number;
  /**
   * What the agent that wrote it did, or null where a person did.
   */
  written: null | { files: number; fixed: number; seconds: null | number };
}

/**
 * Describes what one developer's agents did over a run.
 */
export interface DeveloperTotals {
  ciFixed: number;
  declined: number;
  fixed: number;
  merged: number;
  opened: number;
  problems: number;
  reviews: number;
}

/**
 * Counts how often each key comes up.
 */
export const tally = <Key extends string>(keys: readonly Key[]): Partial<Record<Key, number>> => {
  const counts: Partial<Record<Key, number>> = {};
  for (const key of keys) {
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
};

/**
 * Tells whether a run has come to rest: it is over, or every change it took up is closed and no
 * agent is at work.
 */
export const isSettled = (state: BoardState): boolean => {
  if (state.finished) {
    return true;
  }
  const flows = state.story.lanes.flatMap(lane => lane.flows);
  return (
    flows.length > 0 &&
    flows.every(flow => flow.merged || flow.leftOpen) &&
    state.agents.every(agent => agent.finished !== null)
  );
};

/**
 * Defines how long, on the run's clock, nothing has to happen before a run with work still open
 * counts as quiet.
 */
const QuietSeconds = 90;

/**
 * Tells whether nothing is going on that a chart could follow: the run has come to rest, or no
 * agent has worked for a while.
 */
export const isQuiet = (state: BoardState, runClock: number): boolean =>
  isSettled(state) ||
  (Object.keys(state.pullRequests).length > 0 &&
    state.agents.length > 0 &&
    state.agents.every(
      ({ finished }) => finished !== null && runClock - finished.log >= QuietSeconds,
    ) &&
    Object.values(state.tree.nodes).every(
      ({ endedLog, startedLog }) => runClock - (endedLog ?? startedLog) >= QuietSeconds,
    ));

const cardsOn = (state: BoardState, { number }: PullRequestRow): ReviewCard[] =>
  state.activity.reviewCards.filter(card => card.pullRequest === number);

const isGreen = ({ checks }: PullRequestRow): boolean => {
  switch (checks) {
    case 'failing':
    case 'none':
    case 'pending':
      return false;
    case 'passing':
      return true;
  }
};

const writtenBy = (state: BoardState, agent: AgentRow): NonNullable<PullOutcome['written']> => {
  const dossier = lookup(state.activity.dossiers, agent.id);
  return {
    files: dossier?.writes.length ?? 0,
    fixed: (dossier?.findings ?? []).filter(id =>
      isFixed(lookup(state.activity.findings, id) ?? { fixed: null }),
    ).length,
    seconds: agent.finished === null ? null : agent.finished.log - agent.launchedLog,
  };
};

const outcomeOf = (state: BoardState, row: PullRequestRow): PullOutcome => {
  const flow = state.story.lanes
    .flatMap(lane => lane.flows)
    .find(({ pullRequest }) => pullRequest === row.number);
  // The agent that wrote a change was launched on its issue, before there was a pull request.
  const issue = row.issue ?? flow?.issue ?? null;
  const writer = state.agents.find(
    agent =>
      agent.type.includes('implement') &&
      (agent.pullRequest === row.number || (issue !== null && agent.issue === issue)),
  );
  const cards = cardsOn(state, row);
  const own = cards.filter(({ reviewer }) => reviewer === row.author);
  const given = cards.filter(({ reviewer }) => reviewer !== row.author);
  const answers = tally(
    cards.flatMap(({ threads }) => threads.flatMap(({ outcome }) => outcome ?? [])),
  );
  const runs = state.activity.ciRuns.filter(({ pullRequest }) => pullRequest === row.number);
  const { failed = 0 } = tally(runs.map(run => run.state));
  return {
    answered: { declined: answers.declined ?? 0, fixed: answers.fixed ?? 0 },
    author: row.author,
    // A failed run counts as fixed once a later one passed.
    ci: { failed, fixed: row.merged || isGreen(row) ? failed : 0, runs: runs.length },
    merged: row.merged,
    number: row.number,
    rebased: flow?.steps.find(step => step.key === 'rebase')?.text ?? null,
    selfReview: own.length === 0 ? null : own.reduce((sum, card) => sum + card.threads.length, 0),
    teammates:
      given.length === 0
        ? null
        : {
            approved: (tally(given.map(({ verdict }) => verdict)).APPROVE ?? 0) > 0,
            comments: given.reduce((sum, card) => sum + card.threads.length, 0),
            rounds: given.length,
          },
    title: row.title,
    took:
      writer === undefined || row.mergedLog === null ? null : row.mergedLog - writer.launchedLog,
    written: writer === undefined ? null : writtenBy(state, writer),
  };
};

/**
 * Returns what every pull request of a run went through, in the order they were opened.
 */
export const pullOutcomes = (state: BoardState): PullOutcome[] =>
  Object.values(state.pullRequests)
    .sort((a, b) => a.number - b.number)
    .map(row => outcomeOf(state, row));

/**
 * Returns what one developer's agents did over a run.
 */
export const developerTotals = (state: BoardState, login: string): DeveloperTotals => {
  const own = pullOutcomes(state).filter(({ author }) => author === login);

  const sum = (count: (outcome: PullOutcome) => number): number =>
    own.reduce((total, outcome) => total + count(outcome), 0);
  return {
    ciFixed: sum(({ ci }) => ci.fixed),
    declined: sum(({ answered }) => answered.declined),
    fixed: sum(({ answered }) => answered.fixed),
    merged: own.filter(({ merged }) => merged).length,
    opened: own.length,
    problems: Object.values(state.activity.findings).filter(
      finding =>
        isFixed(finding) &&
        finding.agentId !== null &&
        lookup(state.tree.nodes, finding.agentId)?.developer === login,
    ).length,
    reviews: state.activity.reviewCards.filter(
      ({ pullRequest, reviewer }) =>
        reviewer === login && lookup(state.pullRequests, pullRequest)?.author !== login,
    ).length,
  };
};

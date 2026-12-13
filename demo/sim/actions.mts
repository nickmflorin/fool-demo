import type { Process } from './scheduler.mts';
import type { Origin, PrState, Sim } from './state.mts';
import type {
  Action,
  ActionKind,
  DeveloperId,
  Option,
  StandingOrder,
  WorkOption,
} from './types.mts';

import { addressFeedback, fixCi, markReady, merge, rebase, restack } from './flows/follow.mts';
import { handAddress, handFixCi, handRebase, handReview } from './flows/hand.mts';
import { workIssues } from './flows/implement.mts';
import { reviewPrs } from './flows/review.mts';

const OptionText: Record<Option | WorkOption, string> = {
  addressFeedback: 'address feedback',
  draft: 'open as a draft',
  fixCi: 'fix CI',
  mergeWhenReady: 'merge when ready',
  planFirst: 'plan first',
  planOnPr: 'plan on a draft PR',
  refuteFindings: 'refute findings',
  selfReview: 'self-review',
  stack: 'stacked',
};

export const OrderText: Record<StandingOrder, string> = {
  addressFeedback: 'address feedback as it arrives',
  fixCi: 'fix CI failures as they come in',
  keepRebased: 'keep my PRs rebased and free of conflicts',
  mergeWhenReady: 'merge when ready',
  selfReview: 'self-review every PR I open',
};

const list = (numbers: readonly number[]): string =>
  numbers.map(number => `#${String(number)}`).join(', ');

const withOptions = (text: string, options: readonly (Option | WorkOption)[]): string =>
  options.length === 0 ? text : `${text} (${options.map(option => OptionText[option]).join(', ')})`;

export const textOf = (action: Action): string => {
  switch (action.do) {
    case 'addressFeedback':
      return `address feedback on #${String(action.pr)}`;
    case 'fixCi':
      return `fix CI on #${String(action.pr)}`;
    case 'markReady':
      return `mark #${String(action.pr)} ready for review`;
    case 'merge':
      return `merge #${String(action.pr)}`;
    case 'rebase':
      return `rebase #${String(action.pr)}`;
    case 'restack':
      return 'rebase the whole stack';
    case 'reviewPrs':
      return withOptions(`review ${list(action.prs)}`, action.options);
    case 'standingOrder':
      return `standing order ${action.on ? 'on' : 'off'}: ${OrderText[action.order]}`;
    case 'workBacklog':
      return `work the backlog: ${String(action.count)} issues`;
    case 'workOnIssues':
      return withOptions(
        `work on ${list(action.issues)}${
          action.on === undefined ? '' : ` on top of #${String(action.on)}`
        }`,
        action.options,
      );
  }
};

/**
 * Returns the reason an issue cannot be picked up, or null where it can.
 */
const whyNotReady = (sim: Sim, number: number): null | string => {
  const issue = sim.issues.get(number);
  const name = `#${String(number)}`;
  switch (issue?.state) {
    case 'closed':
      return `${name} is already closed`;
    case 'open':
      break;
    case undefined:
      return `there is no issue ${name}`;
  }
  if (issue.pr !== null) {
    return `${name} already has a pull request, #${String(issue.pr)}`;
  }
  if (issue.owner !== null) {
    return `${sim.nameOf(issue.owner)} is already working on ${name}`;
  }
  return issue.labels.includes('ready') ? null : `${name} needs a design before anyone builds it`;
};

const readyIssues = (sim: Sim): number[] =>
  [...sim.issues.values()].flatMap(issue => {
    switch (issue.state) {
      case 'closed':
        return [];
      case 'open':
        return issue.owner === null && issue.pr === null && issue.labels.includes('ready')
          ? [issue.number]
          : [];
    }
  });

export const openPrsOf = (sim: Sim): PrState[] =>
  [...sim.prs.values()].filter(pr => pr.state === 'open');

/**
 * Returns the issues the backlog takes for a developer: the scenario's plan for them first, then
 * any other ready issue nobody has picked up.
 */
export const backlogOf = (sim: Sim, developer: DeveloperId, count: number): number[] => {
  const ready = readyIssues(sim);
  const planned = (sim.seed.backlog[developer] ?? []).filter(number => ready.includes(number));
  return [...planned, ...ready.filter(number => !planned.includes(number))].slice(0, count);
};

const ownPr = (sim: Sim, developer: DeveloperId, number: number): null | string => {
  const pr = sim.prs.get(number);
  if (pr === undefined) {
    return `there is no pull request #${String(number)}`;
  }
  switch (pr.state) {
    case 'closed':
    case 'merged':
      return `#${String(number)} is ${pr.state}`;
    case 'open':
      return pr.author === developer ? null : `#${String(number)} is ${sim.whoseOf(pr.author)}`;
  }
};

/**
 * Returns the reason an action cannot run now, or null where it can.
 */
export const refusalOf = (sim: Sim, action: Action): null | string => {
  const state = sim.developers.get(action.developer);
  if (state === undefined) {
    return `there is no developer ${action.developer}`;
  }
  const byHand = state.developer.works === 'hand';
  switch (action.do) {
    case 'addressFeedback': {
      const refusal = ownPr(sim, action.developer, action.pr);
      if (refusal !== null) {
        return refusal;
      }
      return sim.unresolvedOf(sim.pr(action.pr)) === 0
        ? `#${String(action.pr)} has no open feedback`
        : null;
    }
    case 'fixCi': {
      const refusal = ownPr(sim, action.developer, action.pr);
      if (refusal !== null) {
        return refusal;
      }
      switch (sim.pr(action.pr).checks) {
        case 'failing':
          return null;
        case 'none':
        case 'passing':
        case 'pending':
          return `CI is not failing on #${String(action.pr)}`;
      }
    }
    case 'markReady': {
      const refusal = ownPr(sim, action.developer, action.pr);
      if (refusal !== null) {
        return refusal;
      }
      return sim.pr(action.pr).draft ? null : `#${String(action.pr)} is not a draft`;
    }
    case 'merge':
      return ownPr(sim, action.developer, action.pr) ?? sim.gateOf(sim.pr(action.pr));
    case 'rebase': {
      const refusal = ownPr(sim, action.developer, action.pr);
      if (refusal !== null) {
        return refusal;
      }
      return sim.pr(action.pr).conflict
        ? null
        : `#${String(action.pr)} is up to date with its base`;
    }
    case 'restack':
      return openPrsOf(sim).some(pr => pr.author === action.developer && pr.conflict)
        ? null
        : 'nothing of yours needs rebasing';
    case 'reviewPrs': {
      if (action.prs.length === 0) {
        return 'no pull requests chosen';
      }
      for (const number of action.prs) {
        const pr = sim.prs.get(number);
        switch (pr?.state) {
          case 'closed':
          case 'merged':
          case undefined:
            return `#${String(number)} is not open`;
          case 'open':
            if (pr.reviewing.has(action.developer)) {
              return `${state.developer.name} is already reviewing #${String(number)}`;
            }
        }
      }
      return null;
    }
    case 'standingOrder':
      return null;
    case 'workBacklog':
      if (byHand) {
        return `${state.developer.name} works by hand and runs no agents`;
      }
      return action.count < 1
        ? 'the count must be at least 1'
        : readyIssues(sim).length === 0
          ? 'no ready issues are left'
          : null;
    case 'workOnIssues': {
      if (byHand) {
        return `${state.developer.name} works by hand and runs no agents`;
      }
      if (action.issues.length === 0) {
        return 'no issues chosen';
      }
      if (action.on !== undefined && !openPrsOf(sim).some(({ number }) => number === action.on)) {
        return `#${String(action.on)} is not an open pull request to stack on`;
      }
      return (
        action.issues.map(number => whyNotReady(sim, number)).find(why => why !== null) ?? null
      );
    }
  }
};

/**
 * Returns the action kinds a developer can submit now, for the ACTION panel.
 */
export const availableKinds = (sim: Sim, developer: DeveloperId): ActionKind[] => {
  const open = openPrsOf(sim);
  const probe: (Action & { do: ActionKind })[] = [
    { developer, do: 'workOnIssues', issues: readyIssues(sim).slice(0, 1), options: [] },
    { developer, do: 'reviewPrs', options: [], prs: open.slice(0, 1).map(pr => pr.number) },
    ...(['addressFeedback', 'fixCi', 'rebase', 'merge'] as const).flatMap(kind =>
      open
        .filter(pr => pr.author === developer)
        .filter(pr => refusalOf(sim, { developer, do: kind, pr: pr.number }) === null)
        .slice(0, 1)
        .map(pr => ({ developer, do: kind, pr: pr.number })),
    ),
    { developer, do: 'restack' },
    { count: 1, developer, do: 'workBacklog' },
    { developer, do: 'standingOrder', on: true, order: 'fixCi' },
  ];
  return [
    ...new Set(probe.filter(action => refusalOf(sim, action) === null).map(action => action.do)),
  ];
};

export const AllFollowUps: Option[] = ['selfReview', 'addressFeedback', 'fixCi', 'mergeWhenReady'];

/**
 * Runs an action as a process of the world.
 */
export function* runAction(sim: Sim, action: Action, origin: Origin, _queueId: string): Process {
  const byHand = sim.developer(action.developer).developer.works === 'hand';
  switch (action.do) {
    case 'addressFeedback':
      yield* byHand
        ? handAddress(sim, action.developer, sim.pr(action.pr))
        : addressFeedback(sim, action.developer, sim.pr(action.pr), origin);
      return;
    case 'fixCi':
      yield* byHand
        ? handFixCi(sim, action.developer, sim.pr(action.pr))
        : fixCi(sim, action.developer, sim.pr(action.pr), origin);
      return;
    case 'markReady':
      yield* markReady(sim, action.developer, sim.pr(action.pr));
      return;
    case 'merge':
      yield* merge(sim, action.developer, sim.pr(action.pr), origin);
      return;
    case 'rebase':
      yield* byHand
        ? handRebase(sim, action.developer, sim.pr(action.pr))
        : rebase(sim, action.developer, sim.pr(action.pr), origin);
      return;
    case 'restack':
      if (byHand) {
        for (const conflicted of openPrsOf(sim).filter(
          pr => pr.author === action.developer && pr.conflict,
        )) {
          yield* handRebase(sim, action.developer, conflicted);
        }
        return;
      }
      yield* restack(sim, action.developer, origin);
      return;
    case 'reviewPrs':
      if (byHand) {
        for (const number of action.prs) {
          yield* handReview(sim, action.developer, sim.pr(number));
        }
        return;
      }
      yield* reviewPrs(
        sim,
        action.developer,
        action.prs,
        action.options.includes('refuteFindings'),
        origin,
      );
      return;
    case 'workBacklog':
      yield* workIssues(
        sim,
        action.developer,
        backlogOf(sim, action.developer, action.count),
        AllFollowUps,
        origin,
        'backlog',
      );
      return;
    case 'workOnIssues':
      yield* workIssues(
        sim,
        action.developer,
        action.issues,
        action.options,
        origin,
        'request',
        action.on,
      );
      return;
    case 'standingOrder':
      sim.setOrder(action.developer, action.order, action.on);
      sim.nodeStep(sim.developer(action.developer).root, 'note', textOf(action));
  }
}

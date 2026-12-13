import type { SimEvent } from './events.mts';
import type { Process } from './scheduler.mts';
import type { PrState } from './state.mts';
import type { Action, Developer, Issue, Pr, World, WorldOptions } from './types.mts';

import { availableKinds, refusalOf, runAction, textOf } from './actions.mts';
import { Autopilot } from './autopilot.mts';
import { Conversation, TalkLabel } from './conversation.mts';
import { startCi } from './flows/ci.mts';
import { post } from './flows/review.mts';
import { paceOf } from './pace.mts';
import { Nick, seedOf, Teammate } from './scenario.mts';
import { wait } from './scheduler.mts';
import { Sim } from './state.mts';
import { targetOf } from './target.mts';

const WatchSeconds = 0.25;

const SessionTitles = {
  agents: { label: 'works the backlog', role: 'orchestrator' },
  hand: { label: 'works by hand', role: 'by hand' },
} as const satisfies Record<Developer['works'], { label: string; role: string }>;

/**
 * Turns what has happened on each open pull request into follow-ups or prompts, as the options
 * and standing orders that cover it say.
 */
function* watch(sim: Sim): Process {
  for (;;) {
    for (const pr of [...sim.prs.values()]) {
      switch (pr.state) {
        case 'closed':
        case 'merged':
          break;
        case 'open':
          if (sim.developer(pr.author).here) {
            evaluate(sim, pr);
          }
      }
    }
    yield wait(WatchSeconds);
  }
}

const evaluate = (sim: Sim, pr: PrState): void => {
  if (pr.isPlanOnly) {
    return;
  }
  const n = `#${String(pr.number)}`;
  const developer = pr.author;
  const quiet = !pr.busy && pr.reviewing.size === 0 && sim.now >= pr.holdUntil;
  if (!pr.selfReviewed && !pr.declinedSelfReview && pr.reviewing.size === 0) {
    sim.occur(
      pr,
      'opened',
      'opened',
      { developer, do: 'reviewPrs', options: [], prs: [pr.number] },
      `Self-review ${n}`,
    );
  }
  switch (pr.checks) {
    case 'failing':
      if (!pr.busy && pr.ci !== null) {
        sim.occur(
          pr,
          'ciFailed',
          pr.ci.runId,
          { developer, do: 'fixCi', pr: pr.number },
          `${n} CI failed: fix it`,
        );
      }
      break;
    case 'none':
    case 'passing':
    case 'pending':
      break;
  }
  const open = pr.threads.filter(thread => !thread.resolved);
  if (open.length > 0 && quiet) {
    sim.occur(
      pr,
      'feedback',
      open.map(thread => thread.id).join(','),
      { developer, do: 'addressFeedback', pr: pr.number },
      `${n} has ${String(open.length)} review ${open.length === 1 ? 'comment' : 'comments'}: ` +
        `address ${open.length === 1 ? 'it' : 'them'}`,
    );
  }
  if (pr.conflict && !pr.busy) {
    sim.occur(
      pr,
      'conflict',
      String(pr.conflictCount),
      { developer, do: 'rebase', pr: pr.number },
      `${n} needs a rebase: rebase it`,
    );
  }
  if (pr.draft && quiet && open.length === 0 && (pr.selfReviewed || pr.declinedSelfReview)) {
    sim.occur(
      pr,
      'ready',
      pr.head,
      { developer, do: 'markReady', pr: pr.number },
      `${n} is ${pr.selfReviewed ? 'self-reviewed, still' : 'still'} a draft: ` +
        'mark it ready for review',
    );
  }
  if (quiet && sim.gateOf(pr) === null) {
    sim.occur(
      pr,
      'mergeable',
      pr.head,
      { developer, do: 'merge', pr: pr.number },
      `${n} is approved and green: merge it`,
    );
  }
};

const issueOf = (sim: Sim, number: number): Issue => {
  const issue = sim.issues.get(number);
  if (issue === undefined) {
    throw new Error(`No issue #${String(number)}.`);
  }
  return {
    assignee: issue.assignee,
    author: issue.author,
    key: issue.key,
    labels: [...issue.labels],
    number: issue.number,
    owner: issue.owner,
    pr: issue.pr,
    ready: issue.labels.includes('ready'),
    state: issue.state,
    title: issue.title,
  };
};

const prOf = (sim: Sim, pr: PrState): Pr => ({
  author: pr.author,
  base: sim.baseOf(pr),
  branch: pr.branch,
  checks: pr.checks,
  conflict: pr.conflict,
  head: pr.head,
  issue: pr.issue,
  number: pr.number,
  review: sim.reviewOf(pr),
  stackedOn: pr.stackedOn,
  state: pr.state,
  title: pr.title,
  unresolvedThreads: sim.unresolvedOf(pr),
});

const opening = (sim: Sim, repo: null | string, talks: boolean): void => {
  sim.emit('scenario', {
    agentCap: 24,
    developers: sim.seed.developers.map(({ id, name }) => ({ login: id, name })),
    kind: 'run.started',
    label: 'SIMULATED RUN',
    product: 'larder',
    ...(repo === null ? {} : { repo }),
    runDate: '2026-12-11',
    scenario: sim.seed.name,
    session: 'fleet-larder',
    teammate: Teammate,
    you: Nick,
  });
  sim.emit('sessions', {
    kind: 'session.state',
    name: 'fleets',
    session: 'fleet-larder',
    state: 'working',
  });
  for (const state of sim.developers.values()) {
    const { developer } = state;
    const titles = SessionTitles[developer.works];
    sim.startNodeWithId(state.root, {
      developer: developer.id,
      kind: 'session',
      label: talks ? TalkLabel : titles.label,
      ...(talks ? { model: 'sonnet' } : {}),
      name: `${developer.name} · ${titles.role}`,
      parent: null,
    });
    sim.nodeState(state.root, 'queued', 'idle');
  }
  for (const issue of sim.issues.values()) {
    sim.emitIssue(issue);
  }
  for (const seed of sim.seed.prs) {
    const pr = sim.pr(seed.number);
    if (talks && pr.stackedOn === null) {
      pr.checks = 'passing';
    }
    sim.emitPr(pr);
    if (seed.seededReview !== null) {
      post(sim, seed.seededReview.by, pr, seed.seededReview.plan, 'teammate');
      pr.holdUntil = 0;
    }
  }
  for (const pr of sim.prs.values()) {
    if (!talks && sim.baseOf(pr) === 'main') {
      startCi(sim, pr);
    }
  }
  sim.caption(
    sim.prs.size === 0
      ? 'A pantry app and a backlog of issues, with nothing started yet'
      : 'A pantry app, a backlog of issues, and pull requests already open',
    'info',
  );
};

/**
 * Builds a world for a scenario and seed. Every demo run comes from one: the autopilot submits
 * the actions in an autonomous run, and the presenter in a manual one.
 */
export const createWorld = (options: WorldOptions): World => {
  const target = targetOf(options.profile, options.pausePoints ?? [], process.cwd());
  const talks = (() => {
    switch (options.scenario) {
      case 'conversation':
        return true;
      case 'single':
      case 'team':
        return false;
    }
  })();
  const mode = talks ? 'manual' : options.mode;
  const sim = new Sim({
    mode,
    pace: paceOf(options.pace),
    pausePlan: target.pausePoints,
    runner: runAction,
    seed: seedOf(options.scenario),
    seedNumber: options.seed,
  });
  opening(sim, target.repo, talks);
  sim.spawn(watch(sim));
  const conversation = talks ? Conversation.of(sim) : null;

  const conversing = (): Conversation => {
    if (conversation === null) {
      throw new Error(
        `Only a conversation takes developers and prompts, not a ${options.scenario} run.`,
      );
    }
    return conversation;
  };

  let autopilot: Autopilot | null = null;

  const startAutopilot = (): void => {
    if (autopilot === null) {
      autopilot = Autopilot.of(sim);
      sim.spawn(autopilot.run());
    }
  };

  switch (mode) {
    case 'autonomous':
      startAutopilot();
      break;
    case 'manual':
      break;
  }
  let ended = false;

  const finished = (): boolean => {
    if (
      talks ||
      sim.busy ||
      sim.prompts().length !== 0 ||
      ![...sim.prs.values()].every(pr => pr.state !== 'open')
    ) {
      return false;
    }
    switch (sim.mode) {
      case 'autonomous':
        return autopilot === null || autopilot.done;
      case 'manual':
        return true;
    }
  };
  return {
    addDeveloper: name => conversing().join(name),
    answer: (promptId, choice, text) => {
      if (conversation === null) {
        sim.answer(promptId, choice);
      } else {
        conversation.answer(promptId, choice, text);
      }
    },
    available: developer => ({
      actions: availableKinds(sim, developer),
      issues: [...sim.issues.keys()].map(number => issueOf(sim, number)),
      prs: [...sim.prs.values()].map(pr => prOf(sim, pr)),
    }),
    get developers() {
      return conversation?.developers ?? sim.seed.developers;
    },
    get finished() {
      return finished();
    },
    prompts: () => sim.prompts(),
    queue: () => sim.queue(),
    removeDeveloper: id => conversing().leave(id),
    repo: target.repo,
    say: (developer, text, actions) => {
      conversing().say(developer, text, actions);
    },
    setMode: next => {
      if (talks) {
        return;
      }
      sim.mode = next;
      switch (next) {
        case 'autonomous':
          autopilot?.resume();
          startAutopilot();
          break;
        case 'manual':
          autopilot?.release();
          break;
      }
    },
    standingOrders: developer => [...(sim.developers.get(developer)?.orders ?? [])],
    submit: (action: Action) => {
      const refusal = refusalOf(sim, action);
      if (refusal !== null) {
        return { ok: false, reason: refusal };
      }
      return { id: sim.start(action, { by: 'presenter', under: null }, textOf(action)), ok: true };
    },
    syncing: false,
    tick: (seconds): SimEvent[] => {
      sim.scheduler.advance(sim.now + seconds);
      if (!ended && finished()) {
        ended = true;
        sim.caption('Every pull request is merged. Nothing is waiting on anyone', 'good');
        sim.emit('scenario', { kind: 'run.finished' });
      }
      return sim.drain();
    },
    get time() {
      return sim.now;
    },
  };
};

import type { Process } from './scheduler.mts';
import type { PrState, Sim } from './state.mts';
import type { Action, DeveloperId } from './types.mts';

import { openPrsOf, textOf } from './actions.mts';
import { Teammate } from './scenario.mts';
import { until, wait } from './scheduler.mts';
import { StandingOrders } from './types.mts';

/**
 * Picks the reviewer the autopilot asks for a pull request: the one who reviewed it already, else
 * someone other than its author, rotating by number.
 */
const reviewerOf = (sim: Sim, pr: PrState): DeveloperId => {
  const earlier = [...pr.reviewedHeads.keys()].find(developer => developer !== pr.author);
  if (earlier !== undefined) {
    return earlier;
  }
  const candidates = [...sim.developers.keys()].filter(developer => developer !== pr.author);
  const agents = candidates.flatMap(developer => {
    switch (sim.developer(developer).developer.works) {
      case 'agents':
        return [developer];
      case 'hand':
        return [];
    }
  });
  if (pr.author === Teammate) {
    return agents.at(pr.number % Math.max(1, agents.length)) ?? candidates.at(0) ?? pr.author;
  }
  return candidates[pr.number % Math.max(1, candidates.length)] ?? pr.author;
};

/**
 * True where a pull request is ready for another developer's eyes and the reviewer has not seen
 * its current head.
 */
const needsReviewFrom = (sim: Sim, pr: PrState, reviewer: DeveloperId): boolean => {
  switch (pr.state) {
    case 'closed':
    case 'merged':
      return false;
    case 'open': {
      if (
        pr.busy ||
        pr.reviewing.size !== 0 ||
        !pr.selfReviewed ||
        sim.unresolvedOf(pr) !== 0 ||
        pr.approvedBy.has(reviewer) ||
        pr.reviewedHeads.get(reviewer) === pr.head ||
        sim.now < pr.holdUntil
      ) {
        return false;
      }
      switch (pr.checks) {
        case 'failing':
        case 'none':
        case 'pending':
          return sim.baseOf(pr) !== 'main';
        case 'passing':
          return true;
      }
    }
  }
};

/**
 * Plays every developer with every option and standing order on, so a run needs no presenter.
 * While the world is manual it submits nothing, and the standing orders it set are off.
 */
export class Autopilot {
  public done = false;
  #asked = new Set<string>();
  readonly #sim: Sim;

  private constructor(sim: Sim) {
    this.#sim = sim;
  }

  public static of(sim: Sim): Autopilot {
    return new Autopilot(sim);
  }

  public release(): void {
    this.#setOrders(false);
  }

  public resume(): void {
    this.#setOrders(true);
  }

  public *run(): Process {
    const sim = this.#sim;
    yield wait(0.5);
    yield until(() => this.#autonomous());
    this.#setOrders(true);
    for (const state of sim.developers.values()) {
      const item = sim.enqueue(state.developer.id, 'every standing order on', 'autopilot');
      sim.setQueueState(item.id, 'done');
      sim.nodeStep(
        state.root,
        'note',
        'standing orders: fix CI, address feedback, keep rebased, self-review, merge when ready',
      );
    }
    sim.caption(
      sim.developers.size > 2
        ? 'Four developers. Three run fleets of agents; the teammate works by hand'
        : 'Nick runs a fleet of agents; the teammate works by hand',
      'info',
    );
    yield wait(0.5);
    yield until(() => this.#autonomous());
    for (const state of sim.developers.values()) {
      const backlog = sim.seed.backlog[state.developer.id] ?? [];
      switch (state.developer.works) {
        case 'agents':
          if (backlog.length > 0) {
            this.#submit({
              count: backlog.length,
              developer: state.developer.id,
              do: 'workBacklog',
            });
            yield wait(0.4);
          }
          break;
        case 'hand':
          break;
      }
    }
    yield wait(1.2);
    yield until(() => this.#autonomous());
    const teammatePrs = openPrsOf(sim).filter(pr => pr.author === Teammate);
    const groups = new Map<DeveloperId, number[]>();
    for (const pr of teammatePrs) {
      const reviewer = reviewerOf(sim, pr);
      groups.set(reviewer, [...(groups.get(reviewer) ?? []), pr.number]);
      this.#asked.add(`${String(pr.number)}:${pr.head}:${reviewer}`);
    }
    for (const [reviewer, prs] of groups) {
      this.#submit({ developer: reviewer, do: 'reviewPrs', options: ['refuteFindings'], prs });
    }
    for (;;) {
      yield wait(0.5);
      yield until(() => this.#autonomous());
      for (const pr of sim.prs.values()) {
        const reviewer = reviewerOf(sim, pr);
        const key = `${String(pr.number)}:${pr.head}:${reviewer}`;
        if (this.#asked.has(key) || !needsReviewFrom(sim, pr, reviewer)) {
          continue;
        }
        const state = sim.developer(reviewer);
        switch (state.developer.works) {
          case 'agents':
            break;
          case 'hand':
            if (state.active > 0) {
              continue;
            }
        }
        this.#asked.add(key);
        const again = pr.reviewedHeads.has(reviewer);
        this.#submit({
          developer: reviewer,
          do: 'reviewPrs',
          options: again ? [] : ['refuteFindings'],
          prs: [pr.number],
        });
      }
      if ([...sim.prs.values()].every(pr => pr.state !== 'open') && !sim.busy) {
        this.done = true;
        return;
      }
    }
  }

  #autonomous(): boolean {
    switch (this.#sim.mode) {
      case 'autonomous':
        return true;
      case 'manual':
        return false;
    }
  }

  #setOrders(on: boolean): void {
    for (const state of this.#sim.developers.values()) {
      for (const order of StandingOrders) {
        this.#sim.setOrder(state.developer.id, order, on);
      }
    }
  }

  #submit(action: Action): void {
    const sim = this.#sim;
    sim.emit('sessions', {
      by: 'autopilot',
      chosen: textOf(action),
      kind: 'decision',
      question: `What does ${sim.nameOf(action.developer)} do next?`,
    });
    sim.start(action, { by: 'autopilot', under: null }, textOf(action));
  }
}

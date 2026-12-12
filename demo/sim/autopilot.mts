import type { Process } from './scheduler.mts';
import type { PrState, Sim } from './state.mts';
import type { Action, DeveloperId, Option, StandingOrder } from './types.mts';

import { openPrsOf, textOf } from './actions.mts';
import { Teammate } from './scenario.mts';
import { wait } from './scheduler.mts';
import { StandingOrders } from './types.mts';

/**
 * Defines the standing orders the presenter takes back in manual mode, so a failed CI run and a
 * merge wait on them; the rest keep reacting for them.
 */
const PresenterDecides = ['fixCi', 'mergeWhenReady'] as const satisfies readonly (Option &
  StandingOrder)[];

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
 * While the world is manual the presenter plays their own developer: the autopilot submits
 * nothing for them, and a failed CI run or a pull request ready to merge waits on the presenter.
 * Every other developer plays on.
 */
export class Autopilot {
  public done = false;
  #asked = new Set<string>();
  /**
   * The follow-ups taken back from the presenter's open pull requests, by number, to give back.
   */
  #handedBack = new Map<number, Option[]>();
  /**
   * When each reviewer gets to a pull request that is ready for them, by the same key as `#asked`.
   */
  #pickedUpAt = new Map<string, number>();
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
      for (const pr of sim.prs.values()) {
        const reviewer = reviewerOf(sim, pr);
        const key = `${String(pr.number)}:${pr.head}:${reviewer}`;
        if (!this.#plays(reviewer) || this.#asked.has(key) || !needsReviewFrom(sim, pr, reviewer)) {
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
        if (!this.#pickedUpAt.has(key)) {
          this.#pickedUpAt.set(key, sim.now + sim.rng.around(sim.pace.pickup));
        }
        if (sim.now < (this.#pickedUpAt.get(key) ?? 0)) {
          continue;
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

  /**
   * Takes the follow-ups the presenter decides off their open pull requests, which the autopilot
   * chose when it started the work, or gives back the ones it took.
   */
  #handBack(presenter: DeveloperId | undefined, on: boolean): void {
    for (const pr of this.#sim.prs.values()) {
      if (on) {
        for (const option of this.#handedBack.get(pr.number) ?? []) {
          pr.follow.add(option);
        }
        continue;
      }
      switch (pr.state) {
        case 'closed':
        case 'merged':
          continue;
        case 'open':
          break;
      }
      if (pr.author === presenter) {
        this.#handedBack.set(
          pr.number,
          PresenterDecides.filter(option => pr.follow.delete(option)),
        );
      }
    }
    if (on) {
      this.#handedBack.clear();
    }
  }

  /**
   * True where the autopilot decides for a developer: every one while the world is autonomous,
   * and every one but the presenter while it is manual.
   */
  #plays(developer: DeveloperId): boolean {
    switch (this.#sim.mode) {
      case 'autonomous':
        return true;
      case 'manual':
        return developer !== this.#sim.seed.developers.at(0)?.id;
    }
  }

  #setOrders(on: boolean): void {
    const presenter = this.#sim.seed.developers.at(0)?.id;
    this.#handBack(presenter, on);
    for (const state of this.#sim.developers.values()) {
      for (const order of StandingOrders) {
        if (
          on ||
          (state.developer.id === presenter && PresenterDecides.some(decided => decided === order))
        ) {
          this.#sim.setOrder(state.developer.id, order, on);
        }
      }
    }
  }

  #submit(action: Action): void {
    const sim = this.#sim;
    if (!this.#plays(action.developer)) {
      return;
    }
    sim.emit('sessions', {
      by: 'autopilot',
      chosen: textOf(action),
      kind: 'decision',
      question: `What does ${sim.nameOf(action.developer)} do next?`,
    });
    sim.start(action, { by: 'autopilot', under: null }, textOf(action));
  }
}

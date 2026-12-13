import type { Process } from './scheduler.mts';
import type { PrState, Sim } from './state.mts';
import type {
  Action,
  Developer,
  DeveloperId,
  LeaveResult,
  Option,
  SayAction,
  WorkOption,
} from './types.mts';

import { openPrsOf, refusalOf, textOf } from './actions.mts';
import { needsReviewFrom } from './autopilot.mts';
import { Narrator } from './narrator.mts';
import { readProceed, readPrompt, readReply, readYesAnd, refusedMergeIn } from './phrases.mts';
import { Nick } from './scenario.mts';
import { wait } from './scheduler.mts';

/**
 * Defines how long Claude takes to start answering a prompt, in seconds.
 */
const ReplySeconds = 2;

/**
 * Defines what the work tree calls a developer's session in a conversation.
 */
export const TalkLabel = 'talks to Claude';

/**
 * Defines the words a developer calls the other one by, whatever their name.
 */
const OtherWords = ['colleague', 'teammate'];

/**
 * Defines how long nothing of a developer's runs before it is their move, in seconds.
 */
const PauseSeconds = 1;

const PlanWaits = 'The plan still waits: say what to change, or say proceed.';

const StillStands = ' My question still stands.';

const WatchSeconds = 0.5;

/**
 * Describes the pull requests a developer asked to review, which are reviewed again after each
 * answer until they are approved: one by its number, or those an author opens during the run.
 */
type ReviewWatch =
  | { by: 'author'; issues: null | readonly number[]; name: string; reviewer: DeveloperId }
  | { by: 'number'; pr: number; reviewer: DeveloperId };

/**
 * Returns what a session says it will do first about the issues it was asked to work on.
 */
const openingOf = (
  issues: string,
  { planFirst, planOnPr }: Partial<Record<Option | WorkOption, boolean>>,
): string => {
  if (planOnPr === true) {
    return `I'll write the plan for ${issues} and open a draft pull request that holds only that.`;
  }
  return planFirst === true
    ? `I'll read ${issues} and write the plan. Nothing changes until you say proceed.`
    : `I'll plan ${issues} and go straight on.`;
};

const WorkNotes = [
  ['stack', "I'll stack each pull request on the one before it"],
  ['draft', "I'll open it as a draft"],
  ['selfReview', "I'll review my own work before anyone else reads it"],
  ['mergeWhenReady', "I'll merge it once it is approved and CI passes"],
] as const satisfies readonly (readonly [Option | WorkOption, string])[];

const idOf = (name: string): DeveloperId => {
  const lower = name.trim().toLowerCase();
  return lower === 'nick' ? Nick : lower;
};

const isGreen = ({ checks }: PrState): boolean => {
  switch (checks) {
    case 'failing':
    case 'none':
    case 'pending':
      return false;
    case 'passing':
      return true;
  }
};

const isNamed = (developer: Developer, name: string): boolean =>
  [developer.id, developer.name.toLowerCase()].includes(
    name.trim().replace(/^@/, '').toLowerCase(),
  );

/**
 * True where words said to a plan ask for other work by number rather than for a change to it.
 */
const asksForOther = (text: string): boolean => {
  const reading = readPrompt(text, { openOf: () => [], own: [] });
  switch (reading.kind) {
    case 'read':
      return true;
    case 'unread':
      return false;
  }
};

/**
 * Returns the pull request an action is on, or null where it is on none or several.
 */
const prPromptOf = (would: Action): null | number => {
  switch (would.do) {
    case 'addressFeedback':
    case 'fixCi':
    case 'markReady':
    case 'merge':
    case 'rebase':
      return would.pr;
    case 'restack':
    case 'standingOrder':
    case 'workBacklog':
    case 'workOnIssues':
      return null;
    case 'reviewPrs':
      return would.prs.length === 1 ? (would.prs.at(0) ?? null) : null;
  }
};

/**
 * Returns whose a pull request is, as Claude says it: the teammate has a role for a name.
 */
/**
 * Returns what a review waits for, as the end of a sentence on someone's pull requests.
 */
const awaitedFor = (issues: null | readonly number[]): string => {
  if (issues === null) {
    return 'request once it is ready';
  }
  const named = issues.map(issue => `#${String(issue)}`).join(' and ');
  return issues.length > 1
    ? `requests for ${named} once each is in the review queue`
    : `request for ${named} once it is in the review queue`;
};

const calledOf = (name: string): string =>
  name.toLowerCase() === 'teammate' ? "your teammate's" : `${name}'s`;

/**
 * Runs a world as conversations: developers join and leave, each says what they want, and Claude's
 * side of every conversation is told as the work happens.
 */
export class Conversation {
  public get developers(): Developer[] {
    return [...this.#sim.developers.values()].flatMap(({ developer, here }) =>
      here ? [developer] : [],
    );
  }
  readonly #asked = new Set<string>();
  readonly #idleSince = new Map<DeveloperId, number>();
  /**
   * The prompts each developer has sent that Claude has not started on.
   */
  readonly #replying = new Map<DeveloperId, number>();
  readonly #sim: Sim;
  readonly #turns = new Map<DeveloperId, 'working' | 'yours'>();
  #watches: ReviewWatch[] = [];

  private constructor(sim: Sim) {
    this.#sim = sim;
  }

  public static of(sim: Sim): Conversation {
    const narrator = Narrator.of(sim);
    sim.listen(body => {
      narrator.hear(body);
    });
    const conversation = new Conversation(sim);
    for (const { id } of conversation.developers) {
      conversation.#turn(id);
    }
    sim.spawn(conversation.#watch());
    return conversation;
  }

  /**
   * Answers a question. Typed words that are neither yes nor no are acted on as a request about
   * the pull request the question is on, and the question comes back while it still stands.
   */
  public answer(promptId: string, choice: 'always' | 'no' | 'once', text = ''): void {
    const prompt = this.#sim.prompts().find(({ id }) => id === promptId);
    const words = text.trim();
    switch (choice) {
      case 'always':
      case 'once':
        this.#sim.answer(promptId, choice);
        return;
      case 'no':
        break;
    }
    const more = readYesAnd(words);
    if (more !== null && prompt !== undefined) {
      this.#sim.answer(promptId, 'once');
      this.#act(prompt.developer, more, null);
      return;
    }
    switch (words === '' || prompt === undefined ? 'no' : readReply(words)) {
      case 'no':
      case 'wait':
        this.#sim.answer(promptId, 'no');
        break;
      case 'question':
      case 'words':
        if (prompt !== undefined && this.#sim.setAside(promptId, words)) {
          this.#act(
            prompt.developer,
            words,
            prPromptOf(prompt.would),
            this.#callsOffMerge(prompt.developer, refusedMergeIn(words)),
          );
        } else {
          this.#sim.answer(promptId, 'no');
        }
        break;
      case 'yes':
        this.#sim.answer(promptId, 'once');
    }
  }

  public join(name: string): Developer {
    const shown = name.trim();
    const { developer, root } = this.#sim.join({ id: idOf(shown), name: shown, works: 'agents' });
    this.#sim.emit('sessions', {
      developer: developer.id,
      kind: 'developer.joined',
      name: developer.name,
    });
    this.#sim.startNodeWithId(root, {
      developer: developer.id,
      kind: 'session',
      label: TalkLabel,
      model: 'sonnet',
      name: `${developer.name} · orchestrator`,
      parent: null,
    });
    this.#sim.nodeState(root, 'queued', 'idle');
    return developer;
  }

  public leave(id: DeveloperId): LeaveResult {
    const developer = this.developers.find(entry => entry.id === id);
    if (developer === undefined) {
      return { ok: false, reason: `there is no developer ${id}` };
    }
    const working = openPrsOf(this.#sim).find(
      pr => pr.author === id && (pr.busy || (pr.ci !== null && !pr.ci.done)),
    );
    if (this.#sim.developer(id).active > 0 || working !== undefined) {
      return { ok: false, reason: `${developer.name} still has work under way` };
    }
    this.#sim.lapse(prompt => prompt.developer === id);
    this.#watches = this.#watches.filter(watch => watch.reviewer !== id);
    this.#sim.leave(id);
    this.#sim.emit('sessions', { developer: id, kind: 'developer.left' });
    return { ok: true };
  }

  public say(id: DeveloperId, text: string, actions?: readonly SayAction[]): void {
    if (!this.#sim.talks(id)) {
      throw new Error(`No developer ${id} in the conversation.`);
    }
    this.#sim.emit('sessions', { developer: id, kind: 'chat.prompt', text });
    this.#replying.set(id, (this.#replying.get(id) ?? 0) + 1);
    this.#turn(id);
    this.#sim.spawn(this.#reply(id, text, actions));
  }

  /**
   * Does what a developer typed, and says which parts of it could not be done. `about` is the pull
   * request the words are on where they answer a question, and `heard` is true where something in
   * them has been acted on already.
   */
  #act(id: DeveloperId, text: string, about: null | number, heard = false): void {
    const reading = readPrompt(text, {
      openOf: name => this.#openOf(this.#nameMeant(id, name)),
      own: about === null ? this.#openOf(this.#sim.nameOf(id)) : [about],
    });
    switch (reading.kind) {
      case 'read':
        for (const said of reading.actions) {
          this.#carryOut(id, said);
        }
        this.#tellMissed(id, reading.missed, about === null ? '' : StillStands);
        break;
      case 'unread':
        if (heard) {
          break;
        }
        this.#sim.tell(
          id,
          about === null
            ? reading.why
            : `I didn't act on "${text}": I don't know how to do that.${StillStands}`,
        );
    }
  }

  #actionOf(
    developer: DeveloperId,
    said: Exclude<SayAction, { kind: 'review-when-opened' }>,
  ): Action {
    switch (said.kind) {
      case 'address-feedback':
        return { developer, do: 'addressFeedback', pr: said.pr };
      case 'fix-ci':
        return { developer, do: 'fixCi', pr: said.pr };
      case 'mark-ready':
        return { developer, do: 'markReady', pr: said.pr };
      case 'merge':
        return { developer, do: 'merge', pr: said.pr };
      case 'rebase':
        return { developer, do: 'rebase', pr: said.pr };
      case 'review-pr':
        return {
          developer,
          do: 'reviewPrs',
          options: ['refuteFindings'],
          prs: [said.pr],
        };
      case 'work-on-issues': {
        const { options = {} } = said;
        const wanted = [
          'planFirst',
          'planOnPr',
          'stack',
          'draft',
          'selfReview',
          'addressFeedback',
          'fixCi',
          'mergeWhenReady',
        ] as const;
        return {
          developer,
          do: 'workOnIssues',
          issues: [...said.issues],
          ...(said.on === undefined ? {} : { on: said.on }),
          options: wanted.filter(option => options[option] === true),
        };
      }
    }
  }

  /**
   * Calls off the merges a developer asked for in advance, where their words turn one down. Says
   * which, or returns false where there is none to call off.
   */
  #callsOffMerge(id: DeveloperId, numbers: null | readonly number[]): boolean {
    if (numbers === null) {
      return false;
    }

    const isMeant = (...named: (null | number)[]): boolean =>
      numbers.length === 0 || named.some(number => number !== null && numbers.includes(number));

    const { orders } = this.#sim.developer(id);
    const called = openPrsOf(this.#sim)
      .filter(pr => pr.author === id && isMeant(pr.number, pr.issue))
      .filter(pr => pr.follow.delete('mergeWhenReady') || orders.has('mergeWhenReady'))
      .map(({ number }) => `#${String(number)}`);
    for (const [issue, by] of this.#sim.mergesToCome) {
      if (by === id && isMeant(issue)) {
        this.#sim.mergesToCome.delete(issue);
        called.push(`the pull request for #${String(issue)}`);
      }
    }
    if (called.length === 0) {
      return false;
    }
    this.#sim.setOrder(id, 'mergeWhenReady', false);
    this.#sim.tell(id, `Okay, I won't merge ${called.join(' or ')} unless you ask me to.`);
    return true;
  }

  #carryOut(developer: DeveloperId, said: SayAction): void {
    switch (said.kind) {
      case 'address-feedback':
      case 'fix-ci':
      case 'mark-ready':
      case 'merge':
      case 'rebase':
      case 'review-pr':
      case 'work-on-issues':
        this.#startSaid(developer, said);
        break;
      case 'review-when-opened':
        this.#reviewWhenOpened(
          developer,
          this.#nameMeant(developer, said.author),
          said.issues ?? null,
        );
    }
  }

  /**
   * Takes words said while a plan waits as the answer to it: go ahead, stop, or a change to make.
   * Returns false where no plan waits, or the words ask for other work instead.
   */
  #heardOnPlan(id: DeveloperId, text: string): boolean {
    const plans = this.#sim.plansOf(id);
    const named = plans.filter(({ issue }) =>
      new RegExp(`(?:#|\\bissue\\s+)${String(issue)}\\b`, 'i').test(text),
    );
    const meant = named.length === 0 ? plans : named;
    if (meant.length === 0) {
      return false;
    }
    for (const plan of meant.length === 1 ? meant : []) {
      const proceed = readProceed(text, plan.issue, {
        openOf: name => this.#openOf(this.#nameMeant(id, name)),
        own: [],
      });
      if (proceed !== null) {
        plan.answered = { options: proceed.options, verdict: 'approved' };
        for (const said of proceed.actions) {
          this.#carryOut(id, said);
        }
        this.#tellMissed(id, proceed.missed);
        return true;
      }
    }
    const more = readYesAnd(text);
    if (more !== null) {
      for (const plan of meant) {
        plan.answered = { verdict: 'approved' };
      }
      this.#act(id, more, null);
      return true;
    }
    switch (readReply(text)) {
      case 'no':
        for (const plan of meant) {
          plan.answered = { verdict: 'dropped' };
        }
        return true;
      case 'question':
        this.#sim.tell(id, `I can't answer that here. ${PlanWaits}`);
        return true;
      case 'wait':
        this.#sim.tell(id, `Okay. ${PlanWaits}`);
        return true;
      case 'words':
        if (this.#callsOffMerge(id, refusedMergeIn(text))) {
          return true;
        }
        break;
      case 'yes':
        for (const plan of meant) {
          plan.answered = { verdict: 'approved' };
        }
        return true;
    }
    if (named.length === 0 && asksForOther(text)) {
      return false;
    }
    if (meant.length > 1) {
      const issues = meant
        .map(({ issue }) => issue)
        .toSorted((left, right) => left - right)
        .map(issue => `#${String(issue)}`)
        .join(' or ');
      this.#sim.tell(id, `Which plan should I change, ${issues}?`);
      return true;
    }
    for (const plan of meant) {
      plan.answered = { change: text, verdict: 'change' };
    }
    return true;
  }

  /**
   * Returns how long nothing of a developer's has run, in seconds.
   */
  #idleFor(id: DeveloperId): number {
    return this.#sim.now - (this.#idleSince.get(id) ?? this.#sim.now);
  }

  /**
   * Leaves a merge to the work that follows the pull request, as one asked for with its issue is.
   */
  #mergeWhenReady(developer: DeveloperId, pr: number, refusal: string): void {
    if (!openPrsOf(this.#sim).some(({ author, number }) => number === pr && author === developer)) {
      this.#sim.tell(developer, `I can't merge #${String(pr)}: ${refusal}.`);
      return;
    }
    this.#sim.pr(pr).follow.add('mergeWhenReady');
    this.#sim.tell(developer, `I'll merge #${String(pr)} as soon as it can be. Now: ${refusal}.`);
  }

  /**
   * Returns the name a developer means, the other developer's where they say "my teammate".
   */
  #nameMeant(speaker: DeveloperId, name: string): string {
    return OtherWords.includes(name.trim().toLowerCase())
      ? (this.developers.find(({ id }) => id !== speaker)?.name ?? name)
      : name;
  }

  #openOf(name: string): number[] {
    return openPrsOf(this.#sim).flatMap(pr =>
      isNamed(this.#sim.developer(pr.author).developer, name) ? [pr.number] : [],
    );
  }

  /**
   * True where a developer who was asked to review a pull request should start now: it has been
   * self-reviewed where that was asked for, and its current head is unread.
   */
  #readyFor(pr: PrState, reviewer: DeveloperId): boolean {
    const { orders } = this.#sim.developer(pr.author);
    const selfReviews =
      !pr.declinedSelfReview && (pr.follow.has('selfReview') || orders.has('selfReview'));
    return needsReviewFrom(this.#sim, pr, reviewer, pr.selfReviewed || !selfReviews);
  }

  *#reply(id: DeveloperId, text: string, actions?: readonly SayAction[]): Process {
    yield wait(ReplySeconds);
    this.#replying.set(id, (this.#replying.get(id) ?? 1) - 1);
    if (actions !== undefined) {
      for (const said of actions) {
        this.#carryOut(id, said);
      }
    } else if (!this.#heardOnPlan(id, text)) {
      this.#act(id, text, null, this.#callsOffMerge(id, refusedMergeIn(text)));
    }
  }

  #reviewWhenOpened(reviewer: DeveloperId, name: string, issues: null | readonly number[]): void {
    if (isNamed(this.#sim.developer(reviewer).developer, name)) {
      this.#sim.tell(reviewer, 'That is your own work. Ask me for a self-review of it instead.');
      return;
    }
    this.#watches.push({ by: 'author', issues, name, reviewer });
    this.#sim.tell(reviewer, `I'll review ${calledOf(name)} pull ${awaitedFor(issues)}.`);
  }

  /**
   * Says what a merge asked for in advance still waits for, once nothing is left for its developer
   * to do on the pull request.
   */
  #sayWhatMergesWaitFor(id: DeveloperId): void {
    const waiting = openPrsOf(this.#sim).filter(
      pr =>
        pr.author === id &&
        pr.follow.has('mergeWhenReady') &&
        isGreen(pr) &&
        this.#sim.unresolvedOf(pr) === 0 &&
        pr.reviewing.size === 0,
    );
    for (const pr of waiting) {
      const reason = this.#sim.gateOf(pr);
      if (reason !== null && this.#sim.once(`merge-waits:${pr.head}:${reason}`)) {
        this.#sim.tell(
          id,
          `CI passed, but I can't merge yet: ${reason}. I'll merge it after that.`,
        );
      }
    }
  }

  #startSaid(
    developer: DeveloperId,
    said: Exclude<SayAction, { kind: 'review-when-opened' }>,
  ): void {
    const action = this.#actionOf(developer, said);
    const refusal = refusalOf(this.#sim, action);
    if (refusal !== null && said.kind === 'merge' && said.whenReady === true) {
      this.#mergeWhenReady(developer, said.pr, refusal);
      return;
    }
    if (refusal !== null) {
      this.#sim.tell(developer, `I can't ${textOf(action)}: ${refusal}.`);
      return;
    }
    switch (said.kind) {
      case 'address-feedback':
      case 'fix-ci':
      case 'mark-ready':
      case 'merge':
      case 'rebase':
        this.#sim.tell(developer, `On it: ${textOf(action)}.`);
        break;
      case 'review-pr':
        this.#sim.tell(developer, `I'll review #${String(said.pr)} now.`);
        this.#watchNumber(developer, said.pr);
        break;
      case 'work-on-issues': {
        const { options = {} } = said;
        const issues = said.issues.map(number => `#${String(number)}`).join(' and ');
        const notes = WorkNotes.flatMap(([option, note]) =>
          options[option] === true
            ? [` ${said.issues.length > 1 ? note.replace('it once', 'each once') : note}.`]
            : [],
        );
        this.#sim.tell(developer, `${openingOf(issues, options)}${notes.join('')}`);
      }
    }
    this.#sim.start(action, { by: 'presenter', under: null }, textOf(action));
  }

  #tellMissed(id: DeveloperId, missed: readonly string[], after = ''): void {
    if (missed.length > 0) {
      this.#sim.tell(
        id,
        `I didn't act on ${missed.map(part => `"${part}"`).join(' or ')}: ` +
          `I don't know how to do that part.${after}`,
      );
    }
  }

  /**
   * Tells a developer's conversation whose move it is, where that has changed. It is theirs once
   * nothing of theirs has run for a moment, so a step that follows another is no pause.
   */
  #turn(id: DeveloperId): void {
    const working = (this.#replying.get(id) ?? 0) > 0 || this.#sim.isWorking(id);
    if (working) {
      this.#idleSince.delete(id);
    } else if (!this.#idleSince.has(id)) {
      this.#idleSince.set(id, this.#sim.now);
    }
    const idleFor = this.#idleFor(id);
    const state = working ? 'working' : 'yours';
    if (
      this.#turns.get(id) === state ||
      (!working && this.#turns.has(id) && idleFor < PauseSeconds)
    ) {
      return;
    }
    this.#turns.set(id, state);
    this.#sim.emit('sessions', { developer: id, kind: 'chat.turn', state });
  }

  *#watch(): Process {
    for (;;) {
      for (const { id } of this.developers) {
        this.#turn(id);
        if (this.#idleFor(id) >= PauseSeconds) {
          this.#sayWhatMergesWaitFor(id);
        }
      }
      yield wait(WatchSeconds);
      this.#sim.lapse(({ kind, would }) => {
        switch (kind) {
          case 'ciFailed':
          case 'conflict':
          case 'feedback':
          case 'mergeable':
          case 'ready':
            return refusalOf(this.#sim, would) !== null;
          case 'opened':
            return (
              refusalOf(this.#sim, would) !== null ||
              (would.do === 'reviewPrs' &&
                would.prs.every(number => this.#sim.pr(number).selfReviewed))
            );
        }
      });
      for (const watch of this.#watches) {
        for (const pr of openPrsOf(this.#sim).filter(open => this.#watched(watch, open))) {
          const key = `${String(pr.number)}:${pr.head}:${watch.reviewer}`;
          if (this.#asked.has(key) || !this.#readyFor(pr, watch.reviewer)) {
            continue;
          }
          this.#asked.add(key);
          const action: Action = {
            developer: watch.reviewer,
            do: 'reviewPrs',
            options: pr.reviewedHeads.has(watch.reviewer) ? [] : ['refuteFindings'],
            prs: [pr.number],
          };
          this.#sim.tell(watch.reviewer, `#${String(pr.number)} is ready: reviewing it now.`);
          this.#sim.start(action, { by: 'presenter', under: null }, textOf(action));
        }
      }
    }
  }

  #watched(watch: ReviewWatch, pr: PrState): boolean {
    switch (watch.by) {
      case 'author':
        return (
          pr.openedAt > 0 &&
          (watch.issues === null || (pr.issue !== null && watch.issues.includes(pr.issue))) &&
          isNamed(this.#sim.developer(pr.author).developer, watch.name)
        );
      case 'number':
        return pr.number === watch.pr;
    }
  }

  /**
   * Keeps reviewing another developer's pull request after this first review, until it is approved.
   */
  #watchNumber(reviewer: DeveloperId, number: number): void {
    const pr = this.#sim.pr(number);
    if (pr.author !== reviewer) {
      this.#asked.add(`${String(number)}:${pr.head}:${reviewer}`);
      this.#watches.push({ by: 'number', pr: number, reviewer });
    }
  }
}

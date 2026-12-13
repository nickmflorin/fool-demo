import type { RunEventBody } from '../mission-control/src/events.ts';
import type { RunGitHubSnapshot } from '../recorder/model/index.mts';

import { readPrompt } from '../sim/phrases.mts';

export type ReviewVerdict = Extract<RunEventBody, { kind: 'review.posted' }>['verdict'];

/**
 * Defines what is known of the reviews: what another developer last said of each pull request, and
 * those whose author has answered everything.
 */
export interface ReviewState {
  answered: ReadonlySet<number>;
  verdicts: ReadonlyMap<number, ReviewVerdict>;
}

type PullRequest = RunGitHubSnapshot['pullRequests'][number];

/**
 * Defines something that happened on GitHub which a developer's session is told, since nothing else
 * would wake it. It says what happened and never what to decide.
 */
export interface Notice {
  login: string;
  /**
   * What the work tree shows, in a few words.
   */
  note: string;
  text: string;
}

export interface NoticeDeveloper {
  login: string;
  name: string;
}

/**
 * Defines where a pull request stands, as far as its author or its reviewer has to hear of it.
 */
interface Standing {
  conflicts: boolean;
  failed: boolean;
  isAnswered: boolean;
  isOpen: boolean;
  isReviewable: boolean;
  isStacked: boolean;
  /**
   * Whether it still has the branch of a merged pull request as its base.
   */
  isStranded: boolean;
  mergeable: boolean;
}

const Nowhere: Standing = {
  conflicts: false,
  failed: false,
  isAnswered: false,
  isOpen: false,
  isReviewable: false,
  isStacked: false,
  isStranded: false,
  mergeable: false,
};

const Failed = new Set<null | string>(['ERROR', 'FAILURE']);

/**
 * Defines what a session runs to have the repository's own workflow say what comes next.
 */
const stateCheck = (number: number): string =>
  `Run yarn workspace @tooling/agents pr-attention check ${String(number)} and do what it says, ` +
  'asking the developer with AskUserQuestion wherever its policy is to ask.';

/**
 * Turns what changes on GitHub into what each session has to hear: the author of a pull request
 * that its checks failed, that it was reviewed, conflicts or can be merged; and a developer who was
 * asked to review the other's work that it is there.
 */
export class Notices {
  readonly #developers: readonly NoticeDeveloper[];
  #standings = new Map<number, Standing>();
  /**
   * The developers who were asked to review the other's work, each with the issues it is for, or
   * null for whatever they open.
   */
  readonly #watching = new Map<string, null | readonly number[]>();

  private constructor(developers: readonly NoticeDeveloper[]) {
    this.#developers = developers;
  }

  public static of(developers: readonly NoticeDeveloper[]): Notices {
    return new Notices(developers);
  }

  /**
   * Returns what the sessions have to hear after a read of GitHub.
   */
  public after(
    { pullRequests }: RunGitHubSnapshot,
    changes: readonly RunEventBody[],
    { answered, verdicts }: ReviewState,
  ): Notice[] {
    const notices = [...this.#onReviews(pullRequests, changes)];
    const standings = new Map<number, Standing>();
    const merged = new Set(
      pullRequests.filter(({ state }) => state === 'MERGED').map(({ headRefName }) => headRefName),
    );
    for (const pr of pullRequests) {
      const before = this.#standings.get(pr.number) ?? Nowhere;
      const now = standingOf(pr, {
        isAnswered: answered.has(pr.number),
        isStranded: merged.has(pr.baseRefName),
        verdict: verdicts.get(pr.number),
      });
      standings.set(pr.number, now);
      notices.push(...this.#toAuthor(pr, before, now), ...this.#toReviewer(pr, before, now));
    }
    this.#standings = standings;
    return notices;
  }

  /**
   * Takes in what a developer asks of their session, for a review of work that is still to come.
   */
  public heard(login: string, text: string): void {
    const reading = readPrompt(text, { openOf: () => [], own: [] });
    switch (reading.kind) {
      case 'read':
        for (const action of reading.actions) {
          if (action.kind === 'review-when-opened') {
            this.#watching.set(login, action.issues ?? null);
          }
        }
        break;
      case 'unread':
    }
  }

  #nameOf(login: string): string {
    return this.#developers.find(developer => developer.login === login)?.name ?? login;
  }

  #onReviews(pullRequests: readonly PullRequest[], changes: readonly RunEventBody[]): Notice[] {
    return changes.flatMap(change => {
      if (change.kind !== 'review.posted' || change.verdict === 'APPROVE') {
        return [];
      }
      const author = pullRequests.find(({ number }) => number === change.pullRequest)?.author
        ?.login;
      if (author === undefined || author === change.reviewer) {
        return [];
      }
      const number = String(change.pullRequest);
      const by = this.#nameOf(change.reviewer);
      return [
        {
          login: author,
          note: `${by} reviewed #${number}`,
          text:
            `${by} reviewed your pull request #${number} and left something to answer. ` +
            'Ask the developer with AskUserQuestion whether to answer it now, and on their yes ' +
            'do it with pr-addressing. Once it is answered and pushed, ask them to look again: ' +
            `gh api -X POST repos/{owner}/{repo}/pulls/${number}/requested_reviewers ` +
            `-f "reviewers[]=${change.reviewer}"`,
        },
      ];
    });
  }

  #toAuthor({ author, number }: PullRequest, before: Standing, now: Standing): Notice[] {
    const login = author?.login ?? '';
    const notices: Notice[] = [];
    if (now.failed && !before.failed) {
      notices.push({
        login,
        note: `CI failed on #${String(number)}`,
        text: `CI failed on your pull request #${String(number)}. ${stateCheck(number)}`,
      });
    }
    if (now.conflicts && !before.conflicts) {
      notices.push({
        login,
        note: `#${String(number)} conflicts`,
        text: `Your pull request #${String(number)} conflicts with its base. ${stateCheck(number)}`,
      });
    }
    if (now.isStranded && !before.isStranded) {
      notices.push({
        login,
        note: `#${String(number)} is based on merged work`,
        text:
          `The pull request #${String(number)} was stacked on has merged. Make main the base of ` +
          `#${String(number)} and rebase it on main with the pr-rebasing skill.`,
      });
    }
    if (before.isStacked && !now.isStacked && now.isOpen) {
      notices.push({
        login,
        note: `#${String(number)} is on main now`,
        text:
          `The pull request #${String(number)} was stacked on has merged, and its base is main ` +
          `now. ${stateCheck(number)}`,
      });
    }
    if (now.mergeable && !before.mergeable) {
      notices.push({
        login,
        note: `#${String(number)} can be merged`,
        text:
          `Your pull request #${String(number)} is approved and its checks passed. Land it ` +
          'with the pr-landing skill if the developer asked for the merge already, and otherwise ' +
          'ask with AskUserQuestion whether to merge it first.',
      });
    }
    return notices;
  }

  #toReviewer(
    { author, closingIssuesReferences, number }: PullRequest,
    before: Standing,
    now: Standing,
  ): Notice[] {
    const isNew = now.isReviewable && !before.isReviewable;
    if (!isNew && !(now.isAnswered && !before.isAnswered)) {
      return [];
    }
    const by = this.#nameOf(author?.login ?? '');
    return [...this.#watching]
      .filter(
        ([login, issues]) =>
          login !== author?.login &&
          (issues === null ||
            closingIssuesReferences.nodes.some(closed => issues.includes(closed.number))),
      )
      .map(([login]) => ({
        login,
        note: `#${String(number)} is ${isNew ? 'ready for review' : 'answered'}`,
        text: isNew
          ? `${by}'s pull request #${String(number)} is open and ready. Review it now, as the ` +
            'developer asked.'
          : `${by} answered your review of #${String(number)}. Look at it ` +
            'again, as the developer asked.',
      }));
  }
}

const standingOf = (
  pr: PullRequest,
  {
    isAnswered,
    isStranded,
    verdict,
  }: Pick<Standing, 'isAnswered' | 'isStranded'> & { verdict: ReviewVerdict | undefined },
): Standing => {
  switch (pr.state) {
    case 'CLOSED':
    case 'MERGED':
      return Nowhere;
    case 'OPEN':
      return {
        conflicts: pr.mergeable === 'CONFLICTING',
        failed: Failed.has(pr.checks),
        isAnswered: asksForChanges(verdict) && isAnswered,
        isOpen: true,
        isReviewable: !pr.isDraft,
        isStacked: pr.baseRefName !== 'main',
        isStranded,
        mergeable:
          approves(verdict) && pr.checks === 'SUCCESS' && !pr.isDraft && pr.baseRefName === 'main',
      };
  }
};

const approves = (verdict: ReviewVerdict | undefined): boolean => {
  switch (verdict) {
    case 'APPROVE':
      return true;
    case 'COMMENT':
    case 'REQUEST_CHANGES':
    case undefined:
      return false;
  }
};

const asksForChanges = (verdict: ReviewVerdict | undefined): boolean => {
  switch (verdict) {
    case 'APPROVE':
    case 'COMMENT':
    case undefined:
      return false;
    case 'REQUEST_CHANGES':
      return true;
  }
};

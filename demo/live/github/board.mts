import { basename } from 'node:path';

import { z } from 'zod';

import type {
  ReviewComment,
  RunEventBody,
  Severity,
  Stage,
  StageStatus,
} from '../../mission-control/src/events.ts';
import type { RunGitHubSnapshot, RunSurroundings } from '../../recorder/model/index.mts';
import type { ReviewVerdict } from '../notices.mts';

import { RunSnapshotQuery } from '../../clients/run-queries.mts';
import { RunGitHubResponseSchema } from '../../recorder/model/index.mts';
import { plain } from '../text.mts';

/**
 * Returns what a table holds under a name GitHub or a person wrote, or null where it has none.
 */
const found = <Table extends object>(
  table: Table,
  name: null | string | undefined,
): null | Table[keyof Table] =>
  typeof name === 'string' && Object.hasOwn(table, name) ? table[name as keyof Table] : null;

type PullRequest = RunGitHubSnapshot['pullRequests'][number];

export interface LiveBoardOptions {
  /**
   * GitHub's API, or what stands in for it.
   */
  api: string;
  repository: string;
  surroundings: RunSurroundings;
  token: string;
}

const CommentFields = 'databaseId path line originalLine diffHunk body author { login }';

/**
 * Defines the query that reads a pull request's reviews with their comments, and its threads with
 * the replies in them.
 */
const ReviewsQuery = [
  'query($owner: String!, $repo: String!, $number: Int!)',
  '{ repository(owner: $owner, name: $repo) { pullRequest(number: $number) {',
  'reviewRequests(first: 10) { nodes { requestedReviewer { ... on User { login } } } }',
  'reviews(last: 20) { nodes { id author { login } body state',
  `comments(first: 30) { nodes { ${CommentFields} replyTo { databaseId } } } } }`,
  'reviewThreads(first: 100) { nodes { isResolved',
  `comments(first: 20) { nodes { ${CommentFields} } } } }`,
  '} } }',
].join(' ');

const FailureQuery = [
  'query($owner: String!, $repo: String!, $number: Int!)',
  '{ repository(owner: $owner, name: $repo) { pullRequest(number: $number) {',
  'commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 20) { nodes {',
  '... on StatusContext { context state description } } } } } } }',
  '} } }',
].join(' ');

const FailureSchema = z.object({
  data: z.object({
    repository: z.object({
      pullRequest: z.object({
        commits: z.object({
          nodes: z.array(
            z.object({
              commit: z.object({
                statusCheckRollup: z
                  .object({
                    contexts: z.object({
                      nodes: z.array(
                        z.object({
                          context: z.string().optional(),
                          description: z.string().nullish(),
                          state: z.string().optional(),
                        }),
                      ),
                    }),
                  })
                  .nullable(),
              }),
            }),
          ),
        }),
      }),
    }),
  }),
});

const FailureLength = 100;

/**
 * Returns what failed from what a check says of itself: the compiler's error by its file and line,
 * and anything else in the check's own words, without the colors of a terminal.
 */
export const failureIn = (description: string): string => {
  const text = plain(description.replaceAll(/(?:\^\[|\u001B)\[\d*m/g, ''))
    .replace(/\s*\(simulated CI\)\s*$/, '')
    .trim();
  const error = /(\S+?\.\w+):(\d+):\d+ - error (TS\d+)/.exec(text);
  return error === null
    ? text.slice(0, FailureLength)
    : `typecheck, ${basename(error[1])}:${error[2]}, ${error[3]}`;
};

const CommentSchema = z.object({
  author: z.object({ login: z.string() }).nullable(),
  body: z.string(),
  databaseId: z.number(),
  diffHunk: z.string().nullish(),
  line: z.number().nullable(),
  originalLine: z.number().nullish(),
  path: z.string(),
});

type Comment = z.infer<typeof CommentSchema>;

const ReviewsSchema = z.object({
  data: z.object({
    repository: z.object({
      pullRequest: z.object({
        reviewRequests: z.object({
          nodes: z.array(
            z.object({ requestedReviewer: z.object({ login: z.string().optional() }).nullable() }),
          ),
        }),
        reviews: z.object({
          nodes: z.array(
            z.object({
              author: z.object({ login: z.string() }).nullable(),
              body: z.string(),
              comments: z.object({
                nodes: z.array(
                  CommentSchema.extend({
                    replyTo: z.object({ databaseId: z.number() }).nullish(),
                  }),
                ),
              }),
              id: z.string(),
              state: z.string(),
            }),
          ),
        }),
        reviewThreads: z.object({
          nodes: z.array(
            z.object({
              comments: z.object({ nodes: z.array(CommentSchema) }),
              isResolved: z.boolean(),
            }),
          ),
        }),
      }),
    }),
  }),
});

type Reviews = z.infer<typeof ReviewsSchema>['data']['repository']['pullRequest'];

const Verdicts = {
  APPROVED: 'APPROVE',
  CHANGES_REQUESTED: 'REQUEST_CHANGES',
  COMMENTED: 'COMMENT',
} as const satisfies Record<string, ReviewVerdict>;

/**
 * Defines the review states that say nothing without words, those that settle a pull request one
 * way or the other, and the pull request states nothing is told of where a run finds them there.
 */
const Wordless = { COMMENTED: true } as const;
const Deciding = { APPROVED: true, CHANGES_REQUESTED: true } as const;
const Settled = { CLOSED: true, MERGED: true } as const;

interface Step {
  operation: Stage;
  progress: number;
  status: StageStatus;
  text: string;
}

const CheckSteps = {
  failed: { operation: 'ci', progress: 1, status: 'failed', text: 'CI failed' },
  passed: { operation: 'ci', progress: 1, status: 'done', text: 'CI passed' },
  running: { operation: 'ci', progress: 0.5, status: 'active', text: 'CI is running' },
} as const satisfies Record<string, Step>;

const Checks = {
  ERROR: CheckSteps.failed,
  EXPECTED: CheckSteps.running,
  FAILURE: CheckSteps.failed,
  PENDING: CheckSteps.running,
  SUCCESS: CheckSteps.passed,
} as const satisfies Record<string, Step>;

const IsOpen = { CLOSED: false, MERGED: false, OPEN: true } as const satisfies Record<
  PullRequest['state'],
  boolean
>;

/**
 * Defines the step a pull request is at, by its state on GitHub and what its checks say.
 */
const StepOf = {
  CLOSED: number => ({
    operation: 'land',
    progress: 1,
    status: 'skipped',
    text: `Closed #${String(number)}`,
  }),
  MERGED: number => ({
    operation: 'land',
    progress: 1,
    status: 'done',
    text: `Merged #${String(number)}`,
  }),
  OPEN: (number, checks) =>
    checks ?? {
      operation: 'open',
      progress: 1,
      status: 'done',
      text: `Opened #${String(number)}`,
    },
} as const satisfies Record<PullRequest['state'], (number: number, checks: null | Step) => Step>;

const Severities = {
  critical: 'high',
  high: 'high',
  important: 'high',
  low: 'low',
  medium: 'medium',
} as const satisfies Record<string, Severity>;

const severityOf = (body: string): Severity =>
  found(Severities, /\b(critical|high|important|medium|low)\b/i.exec(body)?.at(1)?.toLowerCase()) ??
  'low';

const commentOf = (comment: Comment): ReviewComment => ({
  // The kind of finding it was posted as, on a line of its own, says nothing to a reader.
  body: plain(comment.body).replace(/^(?:finding|note)\s*\n+/i, ''),
  excerpt: (comment.diffHunk ?? '')
    .split('\n')
    .slice(1)
    .slice(-3)
    .map(line => line.slice(1)),
  file: comment.path,
  id: String(comment.databaseId),
  line: comment.line ?? comment.originalLine ?? 0,
  severity: severityOf(comment.body),
});

/**
 * Reads the repository on GitHub as it stands, and tells what changed since the last read as the
 * events a simulated run emits: issues, pull requests, their checks, reviews and replies.
 */
export class LiveBoard {
  public get answered(): Set<number> {
    return this.#answered;
  }

  public get verdicts(): Map<number, ReviewVerdict> {
    return this.#verdicts;
  }
  /**
   * The pull requests whose author asked the developer who wanted changes to look again.
   */
  readonly #answered = new Set<number>();
  /**
   * The pull requests that have been open while the run was.
   */
  readonly #ofThisRun = new Set<number>();
  readonly #options: LiveBoardOptions;
  /**
   * What each pull request looked like when its reviews were last read.
   */
  readonly #read = new Map<number, string>();
  /**
   * The reviews and replies told already, by id.
   */
  readonly #seen = new Set<string>();
  readonly #stages = new Map<number, string>();
  #surroundings: RunSurroundings;
  /**
   * What another developer last said of each pull request they reviewed.
   */
  readonly #verdicts = new Map<number, ReviewVerdict>();

  private constructor(options: LiveBoardOptions) {
    this.#options = options;
    this.#surroundings = options.surroundings;
  }

  public static of(options: LiveBoardOptions): LiveBoard {
    return new LiveBoard(options);
  }

  /**
   * Reads GitHub once. Returns what it holds and what changed.
   */
  public async read(at: string): Promise<{ changes: RunEventBody[]; snapshot: RunGitHubSnapshot }> {
    const snapshot = RunGitHubResponseSchema.parse(await this.#ask(RunSnapshotQuery));
    const { events, next } = this.#surroundings.seeingGitHub(snapshot, at);
    this.#surroundings = next;
    const changes = events.map(({ body }) => body as RunEventBody);
    for (const pr of snapshot.pullRequests) {
      changes.push(...(await this.#stageOf(pr)), ...(await this.#reviewsOf(pr)));
    }
    return { changes, snapshot };
  }

  async #ask(query: string, variables: { number?: number } = {}): Promise<unknown> {
    const [owner, repo] = this.#options.repository.split('/');
    const answer = await fetch(`${this.#options.api}/graphql`, {
      body: JSON.stringify({ query, variables: { owner, repo, ...variables } }),
      headers: {
        authorization: `token ${this.#options.token}`,
        'content-type': 'application/json',
      },
      method: 'POST',
      signal: AbortSignal.timeout(20_000),
    });
    if (!answer.ok) {
      throw new Error(`GitHub answered ${String(answer.status)}`);
    }
    return answer.json();
  }

  /**
   * Tells the step a pull request has reached, where that has changed.
   */
  /**
   * Returns what failed in a pull request's checks, or null where GitHub does not say.
   */
  async #failureOf(number: number): Promise<null | string> {
    try {
      const { data } = FailureSchema.parse(await this.#ask(FailureQuery, { number }));
      const failed = data.repository.pullRequest.commits.nodes
        .flatMap(({ commit }) => commit.statusCheckRollup?.contexts.nodes ?? [])
        .find(({ state }) => state === 'ERROR' || state === 'FAILURE');
      return failed?.description == null ? null : failureIn(failed.description);
    } catch {
      // The stage is told without it.
      return null;
    }
  }

  #isNew(id: string): boolean {
    if (this.#seen.has(id)) {
      return false;
    }
    this.#seen.add(id);
    return true;
  }

  #newReplies(number: number, { reviewThreads }: Reviews): RunEventBody[] {
    return reviewThreads.nodes.flatMap(({ comments, isResolved }) => {
      const [first, ...replies] = comments.nodes;
      return replies
        .filter(({ databaseId }) => this.#isNew(`reply:${String(databaseId)}`))
        .map((reply): RunEventBody => {
          const body = plain(reply.body);
          const sha = /\b(?:fixed in|in)\s+`?([0-9a-f]{7,40})\b/i.exec(body)?.at(1) ?? null;
          const outcome = sha === null ? (isResolved ? 'declined' : 'open') : 'fixed';
          return {
            by: reply.author?.login ?? '',
            commentId: String(first.databaseId),
            kind: 'thread.replied',
            outcome,
            pullRequest: number,
            reply: body,
            sha,
            text: body.split('\n', 1).join(''),
          };
        });
    });
  }

  #newReviews(number: number, { reviews }: Reviews): RunEventBody[] {
    return reviews.nodes.flatMap((review): RunEventBody[] => {
      const verdict = found(Verdicts, review.state);
      const comments = review.comments.nodes.filter(({ replyTo }) => (replyTo ?? null) === null);
      // A reply to a comment is a review of its own on GitHub, with nothing in it.
      const isReplyAlone = comments.length === 0 && review.body.trim() === '';
      if (
        verdict === null ||
        (isReplyAlone && review.state in Wordless) ||
        !this.#isNew(`review:${review.id}`)
      ) {
        return [];
      }
      const told = comments.map(commentOf);
      return [
        {
          comments: told,
          findings: told.map(({ body, severity }) => ({
            severity,
            text: body.split('\n', 1).join(''),
          })),
          kind: 'review.posted',
          pullRequest: number,
          reviewer: review.author?.login ?? '',
          reviewerKind: 'agent',
          summary: plain(review.body),
          verdict,
        },
      ];
    });
  }

  async #reviewsOf(pr: PullRequest): Promise<RunEventBody[]> {
    const looks = JSON.stringify([
      pr.reviews.totalCount,
      pr.reviewThreads.nodes,
      pr.reviewDecision,
    ]);
    // One that was over before the run opened is an earlier run's.
    if (IsOpen[pr.state]) {
      this.#ofThisRun.add(pr.number);
    }
    if (
      !this.#ofThisRun.has(pr.number) ||
      pr.reviews.totalCount === 0 ||
      (this.#read.get(pr.number) === looks && !this.#waitsForAnother(pr.number))
    ) {
      return [];
    }
    const { data } = ReviewsSchema.parse(await this.#ask(ReviewsQuery, { number: pr.number }));
    this.#read.set(pr.number, looks);
    const last = data.repository.pullRequest.reviews.nodes.findLast(
      ({ author, state }) => author?.login !== pr.author?.login && state in Deciding,
    );
    const isAskedAgain = data.repository.pullRequest.reviewRequests.nodes.some(
      ({ requestedReviewer }) =>
        requestedReviewer?.login !== undefined && requestedReviewer.login === last?.author?.login,
    );
    if (isAskedAgain) {
      this.#answered.add(pr.number);
    } else {
      this.#answered.delete(pr.number);
    }
    const verdict = found(Verdicts, last?.state);
    if (verdict === null) {
      this.#verdicts.delete(pr.number);
    } else {
      this.#verdicts.set(pr.number, verdict);
    }
    return [
      ...this.#newReviews(pr.number, data.repository.pullRequest),
      ...this.#newReplies(pr.number, data.repository.pullRequest),
    ];
  }

  async #stageOf(pr: PullRequest): Promise<RunEventBody[]> {
    const checks = found(Checks, pr.checks);
    const { operation, progress, status, text } = StepOf[pr.state](pr.number, checks);
    const before = this.#stages.get(pr.number);
    if (before === text || (before === undefined && pr.state in Settled)) {
      return [];
    }
    // A push leaves a pull request without checks for a moment, and opens it no second time.
    if (before !== undefined && IsOpen[pr.state] && checks === null) {
      return [];
    }
    this.#stages.set(pr.number, text);
    const failure = checks === CheckSteps.failed ? await this.#failureOf(pr.number) : null;
    return [
      {
        actor: 'agent',
        kind: 'pr.stage',
        operation,
        progress,
        pullRequest: pr.number,
        queuePosition: null,
        status,
        step: operation,
        text: failure === null ? text : `${text}: ${failure}`,
        writer: null,
      },
    ];
  }

  /**
   * True where the author still has to ask for another review, which changes nothing else that is
   * read of a pull request.
   */
  #waitsForAnother(number: number): boolean {
    return this.#verdicts.has(number) && !this.#answered.has(number);
  }
}

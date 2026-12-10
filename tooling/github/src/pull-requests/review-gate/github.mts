import { z } from 'zod';
import type { Result, ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';
import type { InlineComment } from '@tooling/monorepo/model';
import { BotLogin } from '@tooling/monorepo/model';
import { GitHubRefusedError } from '@tooling/monorepo/model/github/client';

import type { CommandOptions } from '../../git/index.mts';

import { failureOf } from '../../client/index.mts';
import { CommandError } from '../../git/index.mts';

/**
 * Defines the environment variables a `gh` invocation runs with.
 */
export type GhEnv = NonNullable<CommandOptions['env']>;

/**
 * Defines the review events the gate submits.
 */
export type ReviewEvent = 'COMMENT' | 'REQUEST_CHANGES';

/**
 * Defines the action a failed GitHub step attempted and the detail of why it failed.
 */
export interface ReviewGateErrorConfig extends ToolingErrorConfig {
  readonly action: string;
  readonly detail: string;
}

/**
 * An extension of {@link ToolingError} that reports a failed GitHub step of the review gate.
 */
export class ReviewGateError extends ToolingError<ReviewGateErrorConfig> {
  protected describe(): string {
    return `Could not ${this.config.action}: ${this.config.detail}`;
  }
}

/**
 * Defines the fields of the pull request under review that the gate reads.
 */
export interface Snapshot {
  readonly author: string;
  readonly baseRef: string;
  readonly body: string;
  readonly draft: boolean;
  /**
   * The full name of the head repository, or null where a deleted fork leaves none.
   */
  readonly headRepo: null | string;
  readonly headSha: string;
  /**
   * GitHub's mergeability verdict, which can be unknown while GitHub is still computing it.
   */
  readonly mergeableState: string;
  readonly title: string;
}

/**
 * Defines a review the GitHub Action's bot posted on a pull request.
 */
export interface BotReview {
  readonly body: string;
  readonly commitId: string;
  readonly id: number;
  readonly state: string;
}

/**
 * Defines the issue a pull request links to.
 */
export interface LinkedIssue {
  readonly body: string;
  readonly number: number;
  readonly title: string;
}

/**
 * Defines the review to post: its body, its inline comments and the event it submits.
 */
export interface SubmitReviewOptions {
  readonly body: string;
  readonly comments: readonly InlineComment[];
  readonly event: ReviewEvent;
  /**
   * The commit the review attaches to. GitHub accepts a commit older than the current head
   * without error.
   */
  readonly headSha: string;
}

/**
 * Defines the review to dismiss and the message that explains the dismissal.
 */
export interface DismissReviewOptions {
  readonly message: string;
  readonly reviewId: number;
}

/**
 * Defines the header that makes the pulls endpoint return the raw unified diff.
 *
 * Without this media type the endpoint returns JSON.
 */
const DiffAcceptHeader = 'Accept: application/vnd.github.diff';

const TitleIssuePattern = /#(\d+)/;

const BodyIssuePattern = /\b(?:close|fix|resolve)(?:s|d|es)?\s+#(\d+)/i;

const PullSchema = z.object({
  base: z.object({ ref: z.string() }),
  body: z.string().nullable(),
  draft: z.boolean(),
  head: z.object({
    repo: z.object({ full_name: z.string() }).nullable(),
    sha: z.string(),
  }),
  mergeable_state: z.string(),
  title: z.string(),
  user: z.object({ login: z.string() }),
});

const ReviewPagesSchema = z.array(
  z.array(
    z.object({
      body: z.string().nullable(),
      commit_id: z.string(),
      id: z.number(),
      state: z.string(),
      user: z.object({ login: z.string() }).nullable(),
    }),
  ),
);

const IssueSchema = z.object({
  body: z.string().nullable(),
  number: z.number(),
  title: z.string(),
});

const IdSchema = z.object({ id: z.number() });

const linkedNumberOf = ({ body, title }: Snapshot): null | number => {
  const match = TitleIssuePattern.exec(title) ?? BodyIssuePattern.exec(body);
  const digits = match?.at(1);
  return digits === undefined ? null : Number(digits);
};

const isNotFound = ({ cause }: ReviewGateError): boolean => {
  if (!(cause instanceof CommandError)) {
    return false;
  }
  const failure = failureOf(cause);
  return failure instanceof GitHubRefusedError && failure.isNotFound;
};

/**
 * Defines the pull request a {@link GateGithub} works on and how it invokes `gh`.
 */
export interface GateGithubOptions {
  readonly env: GhEnv;
  readonly number: number;
  readonly repo: string;
  readonly runner: (args: readonly string[], options: CommandOptions) => string;
}

interface RunOptions {
  readonly input?: string;
}

/**
 * Owns the gate's calls to GitHub for one pull request, made through the `gh` command line.
 */
export class GateGithub {
  readonly #env: GhEnv;
  readonly #number: number;
  readonly #repo: string;
  readonly #runner: GateGithubOptions['runner'];

  private constructor({ env, number, repo, runner }: GateGithubOptions) {
    this.#env = env;
    this.#number = number;
    this.#repo = repo;
    this.#runner = runner;
  }

  public static of(options: GateGithubOptions): GateGithub {
    return new GateGithub(options);
  }

  /**
   * Dismisses one of the pull request's reviews with a message, and returns the dismissed review's
   * id or the failure GitHub reported.
   *
   * GitHub dismisses only a review whose state is `CHANGES_REQUESTED` or `APPROVED`, and it refuses
   * an empty message.
   */
  public dismissReview({
    message,
    reviewId,
  }: DismissReviewOptions): Result<number, ReviewGateError> {
    const result = this.#fetchJson(
      `dismiss review ${String(reviewId)} on pull request ${String(this.#number)}`,
      [
        'api',
        '-X',
        'PUT',
        `repos/${this.#repo}/pulls/${String(this.#number)}/reviews/${String(reviewId)}/dismissals`,
        '--input',
        '-',
      ],
      IdSchema,
      { input: JSON.stringify({ message }) },
    );
    return result.error === undefined ? { data: result.data.id } : result;
  }

  /**
   * Reads every review the gate's bot has posted on the pull request, across every page.
   *
   * The read needs a `gh` recent enough to support `--slurp`. Without it, `gh` prints each page as
   * an array of its own, one after another, which is not valid JSON.
   */
  public readBotReviews(): Result<readonly BotReview[], ReviewGateError> {
    const result = this.#fetchJson(
      `read the reviews of pull request ${String(this.#number)}`,
      [
        'api',
        '--paginate',
        '--slurp',
        `repos/${this.#repo}/pulls/${String(this.#number)}/reviews?per_page=100`,
      ],
      ReviewPagesSchema,
    );
    if (result.error !== undefined) {
      return result;
    }
    return {
      data: result.data.flat().flatMap(review =>
        review.user?.login === BotLogin
          ? [
              {
                body: review.body ?? '',
                commitId: review.commit_id,
                id: review.id,
                state: review.state,
              },
            ]
          : [],
      ),
    };
  }

  /**
   * Reads the pull request's diff as raw unified diff text.
   */
  public readDiff(): Result<string, ReviewGateError> {
    return this.#run(`read the diff of pull request ${String(this.#number)}`, [
      'api',
      '-H',
      DiffAcceptHeader,
      `repos/${this.#repo}/pulls/${String(this.#number)}`,
    ]);
  }

  /**
   * Reads the issue that the pull request's title, or a closing keyword in its body, names. The
   * result is null where neither names an issue or the issue named does not exist.
   */
  public readLinkedIssue(snapshot: Snapshot): Result<LinkedIssue | null, ReviewGateError> {
    const number = linkedNumberOf(snapshot);
    if (number === null) {
      return { data: null };
    }
    const result = this.#fetchJson(
      `read issue ${String(number)}`,
      ['api', `repos/${this.#repo}/issues/${String(number)}`],
      IssueSchema,
    );
    if (result.error === undefined) {
      return {
        data: {
          body: result.data.body ?? '',
          number: result.data.number,
          title: result.data.title,
        },
      };
    }
    return isNotFound(result.error) ? { data: null } : result;
  }

  /**
   * Reads the pull request as the {@link Snapshot} the gate reviews it from.
   */
  public readSnapshot(): Result<Snapshot, ReviewGateError> {
    const result = this.#fetchJson(
      `read pull request ${String(this.#number)}`,
      ['api', `repos/${this.#repo}/pulls/${String(this.#number)}`],
      PullSchema,
    );
    if (result.error !== undefined) {
      return result;
    }
    return {
      data: {
        author: result.data.user.login,
        baseRef: result.data.base.ref,
        body: result.data.body ?? '',
        draft: result.data.draft,
        headRepo: result.data.head.repo?.full_name ?? null,
        headSha: result.data.head.sha,
        mergeableState: result.data.mergeable_state,
        title: result.data.title,
      },
    };
  }

  /**
   * Posts a review on the pull request, with each inline comment on the new-file side of the diff,
   * and returns the posted review's id.
   */
  public submitReview({
    body,
    comments,
    event,
    headSha,
  }: SubmitReviewOptions): Result<number, ReviewGateError> {
    const result = this.#fetchJson(
      `post a review on pull request ${String(this.#number)}`,
      [
        'api',
        '-X',
        'POST',
        `repos/${this.#repo}/pulls/${String(this.#number)}/reviews`,
        '--input',
        '-',
      ],
      IdSchema,
      {
        input: JSON.stringify({
          body,
          comments: comments.map(comment => ({ ...comment, side: 'RIGHT' })),
          commit_id: headSha,
          event,
        }),
      },
    );
    return result.error === undefined ? { data: result.data.id } : result;
  }

  #fetchJson<T>(
    action: string,
    args: readonly string[],
    schema: z.ZodType<T>,
    options: RunOptions = {},
  ): Result<T, ReviewGateError> {
    const output = this.#run(action, args, options);
    if (output.error !== undefined) {
      return output;
    }
    let json: unknown;
    try {
      json = JSON.parse(output.data);
    } catch (error) {
      return {
        error: new ReviewGateError({ action, cause: error, detail: 'the response is not JSON' }),
      };
    }
    const parsed = schema.safeParse(json);
    return parsed.success
      ? { data: parsed.data }
      : {
          error: new ReviewGateError({
            action,
            cause: parsed.error,
            detail: 'the response does not match its schema',
          }),
        };
  }

  #run(
    action: string,
    args: readonly string[],
    { input }: RunOptions = {},
  ): Result<string, ReviewGateError> {
    try {
      return {
        data: this.#runner(
          args,
          input === undefined ? { cwd: '.', env: this.#env } : { cwd: '.', env: this.#env, input },
        ),
      };
    } catch (error) {
      if (error instanceof CommandError) {
        return { error: new ReviewGateError({ action, cause: error, detail: error.detail }) };
      }
      throw error;
    }
  }
}

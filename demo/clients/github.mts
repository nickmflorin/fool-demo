import { spawnSync } from 'node:child_process';

import type { Result } from '@tooling/lib/errors';

import type {
  Account,
  CreatedPullRequest,
  NewCommentReviewOptions,
  NewIssueOptions,
  NewLabelOptions,
  NewMilestoneOptions,
  NewPullRequestOptions,
  RepositoryBranch,
  RepositoryComparison,
  RepositoryComparisonOptions,
  RepositoryCoordinates,
  RepositoryIssue,
  RepositoryMilestone,
  RepositoryNumberOptions,
  RepositoryPullRequest,
  RepositoryRef,
  RepositoryRefOptions,
  RepositoryRefWriteOptions,
  RepositoryReview,
  RepositoryReviewComment,
  RepositoryWorkflow,
  RepositoryWorkflowRun,
  ReviewReplyOptions,
} from './repository-content.mts';
import type { RunGitHubSnapshot } from '../recorder/model/index.mts';
import type { IScenarioGitHub } from '../scenario/types.mts';
import type { z } from 'zod';

import { RunGitHubResponseSchema } from '../recorder/model/index.mts';

import { DemoClientError } from './errors.mts';
import {
  AccountSchema,
  AnyResponseSchema,
  BranchSchema,
  CollaboratorSchema,
  ComparisonSchema,
  CreatedIdSchema,
  CreatedNumberSchema,
  CreatedPullRequestSchema,
  IssueSchema,
  LabelSchema,
  MilestoneSchema,
  PullRequestSchema,
  RefSchema,
  ReviewCommentSchema,
  ReviewSchema,
  WorkflowRunsSchema,
  WorkflowsSchema,
} from './repository-content.mts';
import { RunSnapshotQuery } from './run-queries.mts';

/**
 * Defines the response header, lowercased, in which GitHub lists a classic token's OAuth scopes.
 */
const OAuthScopesHeader = 'x-oauth-scopes';

const ReadTimeoutMs = 60_000;

/**
 * Runs one `gh` command and returns what it printed, in place of spawning `gh`: how fake mode
 * serves the scenario's calls from the fake GitHub in the same process.
 */
export type GhRunner = (
  args: readonly string[],
  options: { readonly cwd: string; readonly env: NodeJS.ProcessEnv; readonly input?: string },
) => { readonly status: number; readonly stderr: string; readonly stdout: string };

interface DemoGitHubClientOptions {
  readonly cwd: string;
  /**
   * The runner that stands in for the `gh` binary, or undefined to spawn `gh`.
   */
  readonly runner?: GhRunner;
  /**
   * The token `gh` acts with, handed over as `GH_TOKEN`, or undefined to act as the account `gh`
   * is signed in to.
   */
  readonly token?: string;
}

interface SendOptions<Output> {
  readonly method: 'PATCH' | 'POST';
  readonly path: string;
  readonly payload: unknown;
  readonly schema: z.ZodType<Output, z.ZodTypeDef, unknown>;
}

/**
 * A GitHub client for the demo alone: the REST reads and writes the scenario command seeds and
 * resets the demo's content with, and the snapshot the run recorder polls, each run through `gh`.
 */
export class DemoGitHubClient implements IScenarioGitHub {
  readonly #options: DemoGitHubClientOptions;

  private constructor(options: DemoGitHubClientOptions) {
    this.#options = options;
  }

  public static at(options: DemoGitHubClientOptions): DemoGitHubClient {
    return new DemoGitHubClient(options);
  }

  public closeIssue({ number, owner, repo }: RepositoryNumberOptions): Result<null, Error> {
    return this.#sendDiscarding({
      method: 'PATCH',
      path: `repos/${owner}/${repo}/issues/${number}`,
      payload: { state: 'closed' },
    });
  }

  public createCommentReview({
    body,
    comments,
    commitId,
    number,
    owner,
    repo,
  }: NewCommentReviewOptions): Result<number, Error> {
    const created = this.#send({
      method: 'POST',
      path: `repos/${owner}/${repo}/pulls/${number}/reviews`,
      payload: {
        body,
        comments: comments.map(comment => ({ ...comment, side: 'RIGHT' })),
        commit_id: commitId,
        event: 'COMMENT',
      },
      schema: CreatedIdSchema,
    });
    return created.error === undefined ? { data: created.data.id } : created;
  }

  public createIssue({
    body,
    labels,
    milestone,
    owner,
    repo,
    title,
  }: NewIssueOptions): Result<number, Error> {
    const created = this.#send({
      method: 'POST',
      path: `repos/${owner}/${repo}/issues`,
      payload: { body, labels, milestone, title },
      schema: CreatedNumberSchema,
    });
    return created.error === undefined ? { data: created.data.number } : created;
  }

  public createLabel({
    color,
    description,
    name,
    owner,
    repo,
  }: NewLabelOptions): Result<null, Error> {
    return this.#sendDiscarding({
      method: 'POST',
      path: `repos/${owner}/${repo}/labels`,
      payload: { color, description, name },
    });
  }

  public createMilestone({
    description,
    owner,
    repo,
    title,
  }: NewMilestoneOptions): Result<RepositoryMilestone, Error> {
    return this.#send({
      method: 'POST',
      path: `repos/${owner}/${repo}/milestones`,
      payload: { description, title },
      schema: MilestoneSchema,
    });
  }

  public createPullRequest({
    base,
    body,
    head,
    owner,
    repo,
    title,
  }: NewPullRequestOptions): Result<CreatedPullRequest, Error> {
    return this.#send({
      method: 'POST',
      path: `repos/${owner}/${repo}/pulls`,
      payload: { base, body, draft: false, head, title },
      schema: CreatedPullRequestSchema,
    });
  }

  public createRef({ owner, ref, repo, sha }: RepositoryRefWriteOptions): Result<null, Error> {
    return this.#sendDiscarding({
      method: 'POST',
      path: `repos/${owner}/${repo}/git/refs`,
      payload: { ref: `refs/${ref}`, sha },
    });
  }

  public createReviewReply({
    body,
    commentId,
    number,
    owner,
    repo,
  }: ReviewReplyOptions): Result<null, Error> {
    return this.#sendDiscarding({
      method: 'POST',
      path: `repos/${owner}/${repo}/pulls/${number}/comments/${commentId}/replies`,
      payload: { body },
    });
  }

  public deleteRef({ owner, ref, repo }: RepositoryRefOptions): Result<null, Error> {
    const deleted = this.#gh(['api', '-X', 'DELETE', `repos/${owner}/${repo}/git/refs/${ref}`]);
    return deleted.error === undefined ? { data: null } : deleted;
  }

  public forceRef({ owner, ref, repo, sha }: RepositoryRefWriteOptions): Result<null, Error> {
    return this.#sendDiscarding({
      method: 'PATCH',
      path: `repos/${owner}/${repo}/git/refs/${ref}`,
      payload: { force: true, sha },
    });
  }

  public readAccount(login: string): Result<Account, Error> {
    return this.#read(['api', `users/${login}`], AccountSchema);
  }

  public readBranches({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryBranch[], Error> {
    return this.#readList(`repos/${owner}/${repo}/branches?per_page=100`, BranchSchema);
  }

  public readCollaborators({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly string[], Error> {
    return this.#readList(`repos/${owner}/${repo}/collaborators?per_page=100`, CollaboratorSchema);
  }

  public readComparison({
    base,
    head,
    owner,
    repo,
  }: RepositoryComparisonOptions): Result<RepositoryComparison, Error> {
    return this.#read(
      ['api', `repos/${owner}/${repo}/compare/${base}...${head}?per_page=250`],
      ComparisonSchema,
    );
  }

  public readIssuesAndPullRequests({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryIssue[], Error> {
    return this.#readList(`repos/${owner}/${repo}/issues?state=all&per_page=100`, IssueSchema);
  }

  public readLabels({ owner, repo }: RepositoryCoordinates): Result<readonly string[], Error> {
    return this.#readList(`repos/${owner}/${repo}/labels?per_page=100`, LabelSchema);
  }

  public readMatchingRefs({
    owner,
    ref,
    repo,
  }: RepositoryRefOptions): Result<readonly RepositoryRef[], Error> {
    return this.#readList(`repos/${owner}/${repo}/git/matching-refs/${ref}`, RefSchema);
  }

  public readMilestones({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryMilestone[], Error> {
    return this.#readList(
      `repos/${owner}/${repo}/milestones?state=all&per_page=100`,
      MilestoneSchema,
    );
  }

  public readPullRequests({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryPullRequest[], Error> {
    return this.#readList(`repos/${owner}/${repo}/pulls?state=all&per_page=100`, PullRequestSchema);
  }

  public readReviewComments({
    number,
    owner,
    repo,
  }: RepositoryNumberOptions): Result<readonly RepositoryReviewComment[], Error> {
    return this.#readList(
      `repos/${owner}/${repo}/pulls/${number}/comments?per_page=100`,
      ReviewCommentSchema,
    );
  }

  public readReviews({
    number,
    owner,
    repo,
  }: RepositoryNumberOptions): Result<readonly RepositoryReview[], Error> {
    return this.#readList(
      `repos/${owner}/${repo}/pulls/${number}/reviews?per_page=100`,
      ReviewSchema,
    );
  }

  /**
   * Reads the signed-in user's login with the repository's fifty most recently updated issues and
   * pull requests, for the run recorder.
   */
  public readRunSnapshot(): Result<RunGitHubSnapshot, Error> {
    return this.#read(
      [
        'api',
        'graphql',
        '-f',
        `query=${RunSnapshotQuery}`,
        '-F',
        'owner={owner}',
        '-F',
        'repo={repo}',
      ],
      RunGitHubResponseSchema,
    );
  }

  /**
   * Reads the OAuth scopes of the token the client runs with, or null for a token GitHub reports
   * no scopes header for, as it does for a fine-grained token.
   */
  public readTokenScopes(): Result<null | readonly string[], Error> {
    const response = this.#gh(['api', '--include', 'user']);
    if (response.error !== undefined) {
      return response;
    }
    const header = response.data
      .split(/\r?\n/)
      .find(line => line.toLowerCase().startsWith(`${OAuthScopesHeader}:`));
    return {
      data:
        header === undefined
          ? null
          : header
              .slice(OAuthScopesHeader.length + 1)
              .split(',')
              .map(scope => scope.trim())
              .filter(scope => scope !== ''),
    };
  }

  public readViewer(): Result<Account, Error> {
    return this.#read(['api', 'user'], AccountSchema);
  }

  public readWorkflowRuns({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryWorkflowRun[], Error> {
    return this.#read(
      ['api', `repos/${owner}/${repo}/actions/runs?per_page=50`],
      WorkflowRunsSchema,
    );
  }

  public readWorkflows({
    owner,
    repo,
  }: RepositoryCoordinates): Result<readonly RepositoryWorkflow[], Error> {
    return this.#read(['api', `repos/${owner}/${repo}/actions/workflows`], WorkflowsSchema);
  }

  #gh(args: readonly string[], input?: string): Result<string, Error> {
    const { runner, token } = this.#options;
    const env = token === undefined ? process.env : { ...process.env, GH_TOKEN: token };
    if (runner !== undefined) {
      const served = runner(args, { cwd: this.#options.cwd, env, input });
      if (served.status !== 0) {
        const detail = (served.stderr || served.stdout).trim();
        return { error: new DemoClientError(`gh ${args.slice(0, 4).join(' ')}: ${detail}`) };
      }
      return { data: served.stdout };
    }
    const ran = spawnSync('gh', args, {
      cwd: this.#options.cwd,
      encoding: 'utf8',
      env,
      input,
      maxBuffer: 64 * 1024 * 1024,
      timeout: ReadTimeoutMs,
    });
    if (ran.error !== undefined) {
      return { error: new DemoClientError(`gh ${args[1] ?? ''}: ${ran.error.message}`) };
    }
    if (ran.status !== 0) {
      const detail = (ran.stderr || ran.stdout).trim();
      return { error: new DemoClientError(`gh ${args.slice(0, 4).join(' ')}: ${detail}`) };
    }
    return { data: ran.stdout };
  }

  #parse<Output>(
    output: string,
    schema: z.ZodType<Output, z.ZodTypeDef, unknown>,
  ): Result<Output, Error> {
    let json: unknown;
    try {
      json = JSON.parse(output === '' ? 'null' : output);
    } catch (cause) {
      return {
        error: new DemoClientError(`gh returned a response that is not JSON: ${String(cause)}`),
      };
    }
    const parsed = schema.safeParse(json);
    return parsed.success
      ? { data: parsed.data }
      : {
          error: new DemoClientError(`gh returned an unexpected response: ${parsed.error.message}`),
        };
  }

  #read<Output>(
    args: readonly string[],
    schema: z.ZodType<Output, z.ZodTypeDef, unknown>,
  ): Result<Output, Error> {
    const output = this.#gh(args);
    return output.error === undefined ? this.#parse(output.data, schema) : output;
  }

  #readList<Item>(
    path: string,
    schema: z.ZodType<Item, z.ZodTypeDef, unknown>,
  ): Result<readonly Item[], Error> {
    const pages = this.#read(['api', '--paginate', '--slurp', path], schema.array().array());
    return pages.error === undefined ? { data: pages.data.flat() } : pages;
  }

  #send<Output>({ method, path, payload, schema }: SendOptions<Output>): Result<Output, Error> {
    const output = this.#gh(['api', '-X', method, path, '--input', '-'], JSON.stringify(payload));
    return output.error === undefined ? this.#parse(output.data, schema) : output;
  }

  #sendDiscarding(options: Omit<SendOptions<unknown>, 'schema'>): Result<null, Error> {
    const sent = this.#send({ ...options, schema: AnyResponseSchema });
    return sent.error === undefined ? { data: null } : sent;
  }
}

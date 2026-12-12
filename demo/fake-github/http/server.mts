import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { dirname } from 'node:path';

import { z } from 'zod';

import type { RequestContext } from '../api/context.mts';
import type { GraphQLResponse, Resolver } from '../graphql/executor.mts';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { serveRest } from '../api/rest.mts';
import { executeGraphQL, GraphQLFieldError } from '../graphql/executor.mts';
import { Graph } from '../graphql/schema.mts';
import { FakeOwner, fakePathsOf, FakeRepositoryName, FakeTokenPrefix } from '../paths.mts';
import { BareRemote } from '../store/remote.mts';
import { FakeGitHub, FakeGitHubError } from '../store/service.mts';
import { FakeStore } from '../store/store.mts';

const bodyOf = async (request: IncomingMessage): Promise<Buffer> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request as AsyncIterable<Buffer>) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

/**
 * Returns the account a request signs in as, or null where it carries no token of the fake's.
 */
const actorOf = (authorization = ''): null | string => {
  const [scheme, value = ''] = authorization.split(' ');
  const token =
    scheme === 'Basic'
      ? Buffer.from(value, 'base64')
          .toString('utf8')
          .replace(/^[^:]*:/, '')
      : value;
  return token.startsWith(FakeTokenPrefix) ? token.slice(FakeTokenPrefix.length) : null;
};

/**
 * Defines the path of one workflow's runs, of which the simulated GitHub has none: its CI posts
 * statuses.
 */
const WorkflowRuns = /\/actions\/workflows\/[^/]+\/runs$/;

const OwnRepository = `${FakeOwner}/${FakeRepositoryName}`;

/**
 * Defines how the id of something in another repository is written here, where only one is held.
 */
export const ForeignId = /^\w+_other(?:_|$)/;

const IdsSchema = z.object({ ids: z.array(z.string()) });

/**
 * Answers what each id belongs to, which the simulated GitHub's own nodes do not say.
 */
const ownersOf = (variables: unknown): GraphQLResponse => ({
  data: {
    nodes: IdsSchema.parse(variables).ids.map(id => {
      if (id.startsWith('U_')) {
        return { __typename: 'User' };
      }
      const nameWithOwner = ForeignId.test(id) ? 'other/place' : OwnRepository;
      return id.startsWith('R_')
        ? { __typename: 'Repository', nameWithOwner }
        : { __typename: 'Issue', repository: { nameWithOwner } };
    }),
  },
});

const QuerySchema = z.object({
  query: z.string(),
  variables: z.record(z.string(), z.unknown()).nullish(),
});

const PullRequestInputSchema = z.object({
  baseRefName: z.string(),
  body: z.string().nullish(),
  draft: z.boolean().nullish(),
  headRefName: z.string(),
  title: z.string(),
});

/**
 * Defines what stands in for the fields only the real `gh` asks for, which the simulated GitHub
 * keeps nothing about. Any other such field is null.
 */
const UnkeptFields = {
  __type: { fields: [] },
  hasIssuesEnabled: true,
  reactionGroups: [],
} as const satisfies Record<string, unknown>;

const isUnkept = (name: string): name is keyof typeof UnkeptFields =>
  Object.hasOwn(UnkeptFields, name);

/**
 * Fills in the fields the simulated GitHub does not have, so the real `gh` can read the rest.
 */
const filled = (answer: GraphQLResponse): GraphQLResponse => {
  const errors = (answer.errors ?? []).filter(({ message, path, type }) => {
    const name = /^Field '(\w+)'/.exec(message)?.at(1);
    const alias = path?.at(-1);
    if (
      type !== 'undefinedField' ||
      path === undefined ||
      name === undefined ||
      alias === undefined
    ) {
      return true;
    }
    const holder = path
      .slice(0, -1)
      .reduce<unknown>(
        (value, key) => (value as Record<number | string, unknown>)[key],
        answer.data,
      );
    (holder as Record<number | string, unknown>)[alias] = isUnkept(name)
      ? UnkeptFields[name]
      : null;
    return false;
  });
  return errors.length === 0 ? { data: answer.data } : { data: answer.data, errors };
};

/**
 * Returns the resolver of the mutation only the real `gh` sends: its stand-in opens a pull request
 * in the store itself.
 */
const createPullRequest =
  ({ actor, github, refresh }: RequestContext): Resolver =>
  ({ input }) => {
    const { baseRefName, body, draft, headRefName, title } = PullRequestInputSchema.parse(input);
    try {
      const { number } = github.createPullRequest(actor, {
        base: baseRefName,
        body: body ?? '',
        draft: draft ?? false,
        head: headRefName,
        title,
      });
      const context = { actor, github, refresh, state: refresh() };
      return { pullRequest: new Graph(context).pull(github.issue(context.state, number)) };
    } catch (error) {
      if (error instanceof FakeGitHubError) {
        throw new GraphQLFieldError(error.message, 'UNPROCESSABLE');
      }
      throw error;
    }
  };

/**
 * Serves the simulated GitHub over HTTP, its API and its git remote, so what speaks to GitHub
 * itself can be tested against it. A request acts as the account its token names.
 */
export class HttpGitHub {
  /**
   * The requests it got, each with the account it came as.
   */
  public readonly requests: { actor: null | string; url: string }[] = [];

  public get address(): string {
    return `http://127.0.0.1:${String((this.#server.address() as AddressInfo).port)}`;
  }
  readonly #root: string;
  /**
   * Where programs are looked for, git among them.
   */
  readonly #searchPath: string;
  readonly #server: Server;

  private constructor(root: string, searchPath: string) {
    this.#root = root;
    this.#searchPath = searchPath;
    this.#server = createServer((request, response) => {
      void this.#serve(request, response);
    });
  }

  public static async start(root: string, searchPath: string): Promise<HttpGitHub> {
    const github = new HttpGitHub(root, searchPath);
    github.#server.listen(0, '127.0.0.1');
    await once(github.#server, 'listening');
    return github;
  }

  public async close(): Promise<void> {
    this.#server.closeAllConnections();
    this.#server.close();
    await once(this.#server, 'close');
  }

  #contextOf(actor: string): RequestContext {
    const paths = fakePathsOf(this.#root);
    const github = FakeGitHub.of(FakeStore.at(paths.state), BareRemote.at(paths.remote));
    return { actor, github, refresh: () => github.read(), state: github.read() };
  }

  /**
   * Hands a git request to git's own HTTP server, over the simulated GitHub's bare remote.
   */
  #git(request: IncomingMessage, response: ServerResponse, url: URL, body: Buffer): void {
    const { remote } = fakePathsOf(this.#root);
    const served = spawn('git', ['http-backend'], {
      env: {
        CONTENT_TYPE: request.headers['content-type'] ?? '',
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'http.receivepack',
        GIT_CONFIG_VALUE_0: 'true',
        GIT_HTTP_EXPORT_ALL: '1',
        GIT_PROJECT_ROOT: dirname(remote),
        GIT_PROTOCOL: String(request.headers['git-protocol'] ?? ''),
        HTTP_CONTENT_ENCODING: request.headers['content-encoding'] ?? '',
        PATH: this.#searchPath,
        PATH_INFO: url.pathname.replace(/^\/[^/]+/, ''),
        QUERY_STRING: url.search.slice(1),
        REMOTE_USER: 'session',
        REQUEST_METHOD: request.method,
      },
    });
    const out: Buffer[] = [];
    served.stdout.on('data', (data: Buffer) => out.push(data));
    served.on('close', () => {
      const answer = Buffer.concat(out);
      const split = answer.indexOf('\r\n\r\n');
      const headers = Object.fromEntries(
        answer
          .toString('latin1', 0, split)
          .split('\r\n')
          .map(line => line.split(': ', 2) as [string, string]),
      );
      // git names no status where the request went well.
      response.writeHead(
        Object.hasOwn(headers, 'Status') ? Number.parseInt(headers.Status, 10) : 200,
        headers,
      );
      response.end(answer.subarray(split + 4));
    });
    served.stdin.end(body);
  }

  async #serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const body = await bodyOf(request);
    const url = new URL(request.url ?? '/', this.address);
    const actor = actorOf(request.headers.authorization);
    this.requests.push({ actor, url: url.pathname });
    if (actor === null) {
      response.writeHead(401).end('{"message":"Bad credentials"}');
      return;
    }
    if (url.pathname.includes('.git/')) {
      this.#git(request, response, url, body);
      return;
    }
    const context = this.#contextOf(actor);
    const input: unknown = body.length === 0 ? undefined : JSON.parse(body.toString('utf8'));
    if (url.pathname === '/graphql') {
      const asked = QuerySchema.parse(input);
      if (asked.query.startsWith('query Owners(')) {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify(ownersOf(asked.variables)));
        return;
      }
      const graph = new Graph(context);
      const answer = executeGraphQL(asked.query, asked.variables ?? {}, {
        mutation: () => ({ ...graph.mutation(), createPullRequest: createPullRequest(context) }),
        query: () => graph.query(),
      });
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(/^\s*mutation\b/.test(asked.query) ? answer : filled(answer)));
      return;
    }
    if (WorkflowRuns.test(url.pathname)) {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ total_count: 0, workflow_runs: [] }));
      return;
    }
    const answer = serveRest(context, {
      body: input,
      headers: request.headers as Record<string, string>,
      method: request.method ?? 'GET',
      path: url.pathname.slice(1),
      query: url.searchParams,
    });
    response.writeHead(answer.status, { 'content-type': 'application/json', ...answer.headers });
    response.end(answer.body === '' ? '' : JSON.stringify(answer.body));
  }
}

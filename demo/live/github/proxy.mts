import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { join } from 'node:path';
import { TLSSocket } from 'node:tls';
import { promisify } from 'node:util';

import { z } from 'zod';

import type { Refusal } from './policy.mts';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';

import { gitRefusal, judgeApi } from './policy.mts';

const run = promisify(execFile);

/**
 * Defines what a session has in place of a token. `gh` only checks that there is one.
 */
export const Placeholder = 'held-by-the-demo';

/**
 * Defines where yarn reads packages from, which is passed on as it is.
 */
const PackageHosts = ['registry.npmjs.org', 'registry.yarnpkg.com', 'repo.yarnpkg.com'] as const;

/**
 * Defines the file that tells git where the proxy is and how to sign in to it.
 */
const GitConfig = 'git-config';

type Side = 'api' | 'git';

export interface GitHubProxyOptions {
  /**
   * The folder its own is made in, which no other session may read.
   */
  home: string;
  /**
   * Told of each request that is not forwarded, with why.
   */
  onRefused?: (request: string, reason: string) => void;
  /**
   * The one repository it reaches, as owner/name.
   */
  repository: string;
  /**
   * The account's token, which stays in this process.
   */
  token: string;
  /**
   * Where requests go on to, GitHub's own addresses where absent.
   */
  upstream?: { api: string; git: string };
}

/**
 * Defines the address a session's git reaches GitHub at, which is GitHub's own: `gh` and the
 * repository's tools read the repository from it.
 */
const GitHost = 'https://github.com';

const GitHubItself = { api: 'https://api.github.com', git: 'https://github.com' };

const basicOf = (login: string): string => `Basic ${Buffer.from(login).toString('base64')}`;

/**
 * Defines how each side of GitHub takes a token.
 */
const Authorizations = {
  api: token => `token ${token}`,
  git: token => basicOf(`x-access-token:${token}`),
} as const satisfies Record<Side, (token: string) => string>;

/**
 * Defines the files that hold the certificate a run's git takes GitHub by. Only that git trusts it.
 */
const Certificate = 'github.com.pem';
const CertificateKey = 'github.com.key';

/**
 * Defines what on GitHub belongs to a repository, so the id of one can be traced to it.
 */
const Belonging = [
  'CheckRun',
  'CheckSuite',
  'Commit',
  'Issue',
  'IssueComment',
  'Label',
  'Milestone',
  'PullRequest',
  'PullRequestReview',
  'PullRequestReviewComment',
  'PullRequestReviewThread',
  'Ref',
] as const satisfies readonly string[];
const OwnersQuery =
  'query Owners($ids: [ID!]!) { nodes(ids: $ids) { __typename ... on Repository { nameWithOwner }' +
  Belonging.map(type => ` ... on ${type} { repository { nameWithOwner } }`).join('') +
  ' } }';
const OwnersSchema = z.object({
  data: z.object({
    nodes: z.array(
      z
        .object({
          __typename: z.string(),
          nameWithOwner: z.string().nullish(),
          repository: z.object({ nameWithOwner: z.string() }).nullish(),
        })
        .nullable(),
    ),
  }),
});
const People: ReadonlySet<string> = new Set(['Bot', 'Mannequin', 'User']);

/**
 * Defines the most a request may carry, in bytes.
 */
const LargestBody = 64 * 1024 * 1024;

/**
 * Defines the headers of a request that go on to GitHub. The session's own sign-in is never one.
 */
const ForwardedHeaders = [
  'accept',
  'content-encoding',
  'content-type',
  'git-protocol',
  'graphql-features',
  'if-modified-since',
  'if-none-match',
  'user-agent',
  'x-github-api-version',
] as const satisfies readonly string[];

/**
 * Defines the headers of an answer that no longer hold once it has been read and sent again.
 */
const DroppedHeaders: ReadonlySet<string> = new Set([
  'connection',
  'content-encoding',
  'content-length',
  'set-cookie',
  'transfer-encoding',
]);

const bodyOf = async (request: IncomingMessage): Promise<Buffer | null> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > LargestBody) {
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

/**
 * Reaches one repository on GitHub for one session, with a token the session never holds. `gh`
 * comes in over a Unix socket and git over a local address, and only what concerns the repository
 * goes on to GitHub.
 */
export class GitHubProxy {
  /**
   * A folder of the session's own, which goes when the proxy closes.
   */
  public readonly directory: string;

  /**
   * The environment that points a session's `gh` and git here, and away from what this machine is
   * signed in with.
   */
  public get environment(): Readonly<Record<string, string>> {
    const { port } = this.#git.address() as AddressInfo;
    const config = [
      ...['git@github.com:', 'ssh://git@github.com/'].map(
        remote => [`url.${GitHost}/.insteadOf`, remote] as const,
      ),
      // The key is in this file alone: what is in the environment, any program of this user reads.
      ['include.path', join(this.directory, GitConfig)],
      [`http.${GitHost}.proxyAuthMethod`, 'basic'],
      [`http.${GitHost}.sslCAInfo`, join(this.directory, Certificate)],
      ['credential.helper', ''],
      ['lfs.locksverify', 'false'],
      [`lfs.${GitHost}/${this.#options.repository}.git/info/lfs.locksverify`, 'false'],
      ['core.sshCommand', '/usr/bin/false'],
    ] as const;
    return {
      GH_CONFIG_DIR: join(this.directory, 'gh'),
      GH_PROMPT_DISABLED: '1',
      GH_TOKEN: Placeholder,
      GIT_CONFIG_COUNT: String(config.length),
      GIT_TERMINAL_PROMPT: '0',
      // `gh` keeps some answers on disk, and each account's are its own.
      XDG_CACHE_HOME: join(this.directory, 'cache'),
      YARN_HTTPS_PROXY: `http://packages:${this.#packagesKey}@127.0.0.1:${String(port)}`,
      ...Object.fromEntries(
        config.flatMap(([key, value], index) => [
          [`GIT_CONFIG_KEY_${String(index)}`, key],
          [`GIT_CONFIG_VALUE_${String(index)}`, value],
        ]),
      ),
    };
  }

  public get socket(): string {
    return join(this.directory, 'api.sock');
  }
  readonly #api: Server;
  readonly #git: Server;
  /**
   * What git signs in to the proxy with, so no other program on this machine can use it.
   */
  readonly #key = randomBytes(16).toString('hex');
  /**
   * The connections that signed in as the session's.
   */
  readonly #known = new WeakSet<object>();
  /**
   * The ids found to be of the repository.
   */
  readonly #knownIds = new Set<string>();
  readonly #options: GitHubProxyOptions;
  /**
   * What yarn signs in with, which reaches packages and nothing else.
   */
  readonly #packagesKey = randomBytes(16).toString('hex');

  private constructor(options: GitHubProxyOptions) {
    this.#options = options;
    mkdirSync(options.home, { recursive: true });
    this.directory = mkdtempSync(join(options.home, 'proxy-'));
    this.#api = createServer((request, response) => {
      void this.#answer(request, response, 'api');
    });
    this.#git = createServer((request, response) => {
      void this.#answer(request, response, 'git');
    });
    this.#git.on('connect', (request: IncomingMessage, socket: Duplex) => {
      this.#connect(request, socket);
    });
  }

  public static async start(options: GitHubProxyOptions): Promise<GitHubProxy> {
    const proxy = new GitHubProxy(options);
    const config = join(proxy.directory, 'gh');
    await run('openssl', [
      ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2'],
      ...['-subj', '/CN=github.com', '-addext', 'subjectAltName=DNS:github.com'],
      ...['-keyout', join(proxy.directory, CertificateKey)],
      ...['-out', join(proxy.directory, Certificate)],
    ]);
    mkdirSync(config);
    writeFileSync(
      join(config, 'config.yml'),
      `version: "1"\nprompt: disabled\nhttp_unix_socket: ${proxy.socket}\n`,
    );
    proxy.#api.listen(proxy.socket);
    proxy.#git.listen(0, '127.0.0.1');
    await Promise.all([once(proxy.#api, 'listening'), once(proxy.#git, 'listening')]);
    const { port } = proxy.#git.address() as AddressInfo;
    writeFileSync(
      join(proxy.directory, GitConfig),
      `[http "${GitHost}"]\n\tproxy = http://session:${proxy.#key}@127.0.0.1:${String(port)}\n`,
      { mode: 0o600 },
    );
    return proxy;
  }

  public async close(): Promise<void> {
    for (const server of [this.#api, this.#git]) {
      server.closeAllConnections();
      server.close();
    }
    await Promise.all([once(this.#api, 'close'), once(this.#git, 'close')]);
    rmSync(this.directory, { force: true, recursive: true });
  }

  async #answer(request: IncomingMessage, response: ServerResponse, side: Side): Promise<void> {
    try {
      const body = await bodyOf(request);
      const path = this.#pathOf(request, side) ?? 'an unknown address';
      const reason = body === null ? 'it is too large' : await this.#refusalOf(request, body, side);
      if (reason !== null || body === null) {
        this.#options.onRefused?.(`${request.method ?? ''} ${path}`, reason ?? '');
        response.writeHead(403, { 'content-type': 'application/json' });
        response.end(
          JSON.stringify({ message: `The demo did not send this on: ${reason ?? ''}.` }),
        );
        return;
      }
      await this.#forward(request, response, body, side);
    } catch {
      if (!response.headersSent) {
        response.writeHead(502, { 'content-type': 'application/json' });
      }
      response.end(JSON.stringify({ message: 'GitHub could not be reached.' }));
    }
  }

  /**
   * Takes git's connection to GitHub as GitHub would, with the certificate made for this run, so
   * what is asked can be read, and passes yarn's on to where packages are. Anything that does not
   * sign in, or asks for another host, is cut off.
   */
  #connect(request: IncomingMessage, socket: Duplex): void {
    const [host = '', port] = (request.url ?? '').split(':');
    const isPackages = PackageHosts.some(name => name === host);
    if (
      port !== '443' ||
      (host !== 'github.com' && !isPackages) ||
      request.headers['proxy-authorization'] !==
        basicOf(isPackages ? `packages:${this.#packagesKey}` : `session:${this.#key}`)
    ) {
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }
    if (isPackages) {
      const registry = connect(Number(port), host, () => {
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        registry.pipe(socket).pipe(registry);
      });
      registry.on('error', () => socket.destroy());
      socket.on('error', () => registry.destroy());
      return;
    }
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    const secure = new TLSSocket(socket, {
      cert: readFileSync(join(this.directory, Certificate)),
      isServer: true,
      key: readFileSync(join(this.directory, CertificateKey)),
    });
    secure.on('error', () => {
      secure.destroy();
    });
    this.#known.add(secure);
    this.#git.emit('connection', secure);
  }

  async #forward(
    request: IncomingMessage,
    response: ServerResponse,
    body: Buffer,
    side: Side,
  ): Promise<void> {
    const { token, upstream } = this.#options;
    const path = this.#pathOf(request, side) ?? '/';
    const headers = new Headers({ authorization: Authorizations[side](token) });
    for (const name of ForwardedHeaders) {
      const value = request.headers[name];
      if (typeof value === 'string') {
        headers.set(name, value);
      }
    }
    const answer = await fetch(`${(upstream ?? GitHubItself)[side]}${path}`, {
      body: body.length === 0 ? null : new Uint8Array(body),
      headers,
      method: request.method ?? 'GET',
      // A redirect goes back to the session, so the token is never sent to another address.
      redirect: 'manual',
    });
    response.writeHead(
      answer.status,
      Object.fromEntries([...answer.headers].filter(([name]) => !DroppedHeaders.has(name))),
    );
    response.end(Buffer.from(await answer.arrayBuffer()));
  }

  /**
   * Returns the path a request asks GitHub for, or null where a git one does not come from the
   * session.
   */
  #pathOf(request: IncomingMessage, side: Side): null | string {
    const url = request.url ?? '/';
    switch (side) {
      case 'api':
        return url;
      case 'git':
        return this.#known.has(request.socket) ? url : null;
    }
  }

  async #refusalOf(request: IncomingMessage, body: Buffer, side: Side): Promise<Refusal> {
    const url = this.#pathOf(request, side);
    if (url === null) {
      return 'it does not come from the session';
    }
    const method = request.method ?? '';
    switch (side) {
      case 'api': {
        if (request.headers.host !== 'api.github.com') {
          return `${request.headers.host ?? 'it'} is not GitHub's API`;
        }
        if (request.headers['content-encoding'] !== undefined) {
          return 'its body is packed, so it cannot be read';
        }
        const { ids, refusal } = judgeApi(
          { body: body.toString('utf8'), method, url },
          this.#options.repository,
        );
        return refusal ?? (await this.#strangeIdIn(ids));
      }
      case 'git':
        return gitRefusal({ body, method, url }, this.#options.repository);
    }
  }

  /**
   * Returns why a request may not name one of its ids, or null where each is of the repository or
   * of a person. An id is asked after once.
   */
  async #strangeIdIn(ids: readonly string[]): Promise<Refusal> {
    const unknown = ids.filter(id => !this.#knownIds.has(id));
    if (unknown.length === 0) {
      return null;
    }
    const { token, upstream } = this.#options;
    const answer = await fetch(`${(upstream ?? GitHubItself).api}/graphql`, {
      body: JSON.stringify({ query: OwnersQuery, variables: { ids: unknown } }),
      headers: { authorization: Authorizations.api(token), 'content-type': 'application/json' },
      method: 'POST',
      redirect: 'manual',
    });
    const { data } = OwnersSchema.parse(await answer.json());
    for (const [index, id] of unknown.entries()) {
      const node = data.nodes.at(index) ?? null;
      const owner = node?.nameWithOwner ?? node?.repository?.nameWithOwner ?? null;
      const isOwn = owner?.toLowerCase() === this.#options.repository.toLowerCase();
      if (!isOwn && !(owner === null && node !== null && People.has(node.__typename))) {
        return `${id} is not of ${this.#options.repository}`;
      }
      this.#knownIds.add(id);
    }
    return null;
  }
}

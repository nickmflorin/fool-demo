import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import type { RequestContext } from '../api/context.mts';
import type { RestResponse } from '../api/rest.mts';
import type { FakeIssue } from '../store/types.mts';

import { htmlUrlOf } from '../api/context.mts';
import { serveRest } from '../api/rest.mts';
import { executeGraphQL } from '../graphql/executor.mts';
import { Graph } from '../graphql/schema.mts';
import { FakeTokenPrefix, fakePathsOf, fakeRootOf, Presenter } from '../paths.mts';
import { BareRemote } from '../store/remote.mts';
import { FakeGitHub, FakeGitHubError, latestStatusesOf } from '../store/service.mts';
import { FakeStore } from '../store/store.mts';

import { availableFields, bucketOf, checkJson, pickFields } from './fields.mts';

export interface GhInvocation {
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly input?: string;
}

export interface GhResult {
  readonly status: number;
  readonly stderr: string;
  readonly stdout: string;
}

class Output {
  public stderr = '';
  public stdout = '';

  public err(text: string): void {
    this.stderr += text.endsWith('\n') ? text : `${text}\n`;
  }

  public out(text: string): void {
    this.stdout += text.endsWith('\n') ? text : `${text}\n`;
  }
}

class UsageError extends Error {}

/**
 * Parses `gh`-style flags: `--name value`, `--name=value`, `-n value` and booleans, by a table of
 * the flags a command takes.
 */
const parseFlags = (
  args: readonly string[],
  spec: Readonly<Record<string, { readonly alias?: string; readonly value: boolean }>>,
): { readonly flags: Map<string, string[]>; readonly positionals: string[] } => {
  const flags = new Map<string, string[]>();
  const positionals: string[] = [];
  const byAlias = new Map(Object.entries(spec).flatMap(([name, entry]) => (entry.alias === undefined ? [] : [[entry.alias, name] as const])));
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (arg === '--') {
      positionals.push(...args.slice(index + 1));
      break;
    }
    if (!arg.startsWith('-') || arg === '-') {
      positionals.push(arg);
      continue;
    }
    let name: string;
    let inline: string | undefined;
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
      inline = eq === -1 ? undefined : arg.slice(eq + 1);
    } else {
      const letter = arg.slice(1, 2);
      name = byAlias.get(letter) ?? letter;
      inline = arg.length > 2 ? arg.slice(2).replace(/^=/, '') : undefined;
    }
    const entry = spec[name];
    if (entry === undefined) {
      throw new UsageError(`unknown flag: ${arg}`);
    }
    let value = 'true';
    if (entry.value) {
      if (inline !== undefined) {
        value = inline;
      } else {
        index += 1;
        value = args[index] ?? '';
      }
    } else if (inline !== undefined) {
      value = inline;
    }
    flags.set(name, [...(flags.get(name) ?? []), value]);
  }
  return { flags, positionals };
};

const one = (flags: Map<string, string[]>, name: string): string | undefined => flags.get(name)?.at(-1);

const has = (flags: Map<string, string[]>, name: string): boolean => flags.has(name) && one(flags, name) !== 'false';

const listOf = (flags: Map<string, string[]>, name: string): string[] =>
  (flags.get(name) ?? []).flatMap(value => value.split(',')).map(value => value.trim()).filter(Boolean);

const CommonFlags = {
  help: { alias: 'h', value: false },
  hostname: { value: true },
  jq: { alias: 'q', value: true },
  json: { value: true },
  repo: { alias: 'R', value: true },
  template: { alias: 't', value: true },
  web: { alias: 'w', value: false },
} as const;

/**
 * Runs `gh` against the fake GitHub: the subcommands and `gh api` paths the repository uses, read
 * and written through the store, with `gh`'s own exit statuses and output shapes.
 */
export class FakeGh {
  readonly #github: FakeGitHub;
  readonly #invocation: GhInvocation;
  readonly #output = new Output();

  private constructor(github: FakeGitHub, invocation: GhInvocation) {
    this.#github = github;
    this.#invocation = invocation;
  }

  public static run(args: readonly string[], invocation: GhInvocation): GhResult {
    const root = fakeRootOf(invocation.env);
    const paths = fakePathsOf(root);
    const github = FakeGitHub.of(FakeStore.at(paths.state), BareRemote.at(paths.remote));
    const gh = new FakeGh(github, invocation);
    let status: number;
    try {
      status = gh.#dispatch(args);
    } catch (error) {
      if (error instanceof UsageError) {
        gh.#output.err(error.message);
        status = 1;
      } else if (error instanceof FakeGitHubError) {
        gh.#output.err(`${error.message} (HTTP ${error.status})`);
        status = 1;
      } else {
        gh.#output.err(`fake gh: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
        status = 1;
      }
    }
    gh.#log(root, args, status);
    return { status, stderr: gh.#output.stderr, stdout: gh.#output.stdout };
  }

  /**
   * Waits out a `--watch` the way `gh pr checks --watch` does, polling the store. Asynchronous, so
   * the stand-in binary uses it while in-process callers never do.
   */
  public static async watchChecks(args: readonly string[], invocation: GhInvocation): Promise<GhResult> {
    const intervalFlag = args.indexOf('--interval');
    const seconds = intervalFlag === -1 ? 10 : Number(args[intervalFlag + 1] ?? '10');
    const without = args.filter((arg, index) => arg !== '--watch' && arg !== '--fail-fast' && !(intervalFlag !== -1 && (index === intervalFlag || index === intervalFlag + 1)));
    const deadline = Date.now() + 30 * 60_000;
    for (;;) {
      const result = FakeGh.run(without, invocation);
      if (result.status !== 8 || Date.now() > deadline) return result;
      await sleep(Math.max(1, seconds) * 1000);
    }
  }

  get #actor(): string {
    const token = this.#invocation.env.GH_TOKEN ?? this.#invocation.env.GITHUB_TOKEN ?? '';
    if (token.startsWith(FakeTokenPrefix)) return token.slice(FakeTokenPrefix.length);
    return this.#invocation.env.FAKE_GITHUB_ACTOR ?? Presenter;
  }

  #context(): RequestContext {
    const context: RequestContext = {
      actor: this.#actor,
      github: this.#github,
      refresh: () => this.#github.read(),
      state: this.#github.read(),
    };
    return context;
  }

  #dispatch(args: readonly string[]): number {
    const [command, ...rest] = args;
    switch (command) {
      case 'api':
        return this.#api(rest);
      case 'pr':
        return this.#pr(rest);
      case 'issue':
        return this.#issue(rest);
      case 'repo':
        return this.#repo(rest);
      case 'auth':
        return this.#auth(rest);
      case 'run':
        return this.#run(rest);
      case 'workflow':
        if (rest[0] === 'list') {
          this.#output.out('CI\tactive\t1');
          return 0;
        }
        return this.#unsupported(args);
      case 'label':
        return this.#label(rest);
      case '--version':
      case 'version':
        this.#output.out('gh version 2.97.0-fake (fake GitHub: demo/fake-github)');
        return 0;
      case '__fake':
        return this.#internal(rest);
      case 'help':
      case 'completion':
      case 'config':
      case 'alias':
      case undefined:
        return this.#passThrough(args);
      default:
        if (args.includes('--help') || args.includes('-h')) return this.#passThrough(args);
        return this.#unsupported(args);
    }
  }

  // ---- gh api -----------------------------------------------------------------------------------

  #api(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, {
      cache: { value: true },
      field: { alias: 'F', value: true },
      header: { alias: 'H', value: true },
      hostname: { value: true },
      include: { alias: 'i', value: false },
      input: { value: true },
      jq: { alias: 'q', value: true },
      method: { alias: 'X', value: true },
      paginate: { value: false },
      preview: { alias: 'p', value: true },
      'raw-field': { alias: 'f', value: true },
      silent: { value: false },
      slurp: { value: false },
      template: { alias: 't', value: true },
      verbose: { value: false },
      'allow-escape-sequences': { value: false },
    });
    const endpoint = positionals[0];
    if (endpoint === undefined) throw new UsageError('accepts 1 arg(s), received 0');
    const context = this.#context();
    const fields: Record<string, unknown> = {};
    for (const raw of flags.get('raw-field') ?? []) {
      const [key, value] = this.#splitField(raw);
      this.#assignField(fields, key, this.#placeholders(value, context));
    }
    for (const raw of flags.get('field') ?? []) {
      const [key, value] = this.#splitField(raw);
      this.#assignField(fields, key, this.#typedField(value, context));
    }
    const headers: Record<string, string> = {};
    for (const header of flags.get('header') ?? []) {
      const index = header.indexOf(':');
      if (index !== -1) headers[header.slice(0, index).trim().toLowerCase()] = header.slice(index + 1).trim();
    }
    const inputFile = one(flags, 'input');
    let body: unknown = undefined;
    if (inputFile !== undefined) {
      const text = inputFile === '-' ? (this.#invocation.input ?? '') : readFileSync(inputFile, 'utf8');
      body = text.trim() === '' ? {} : JSON.parse(text);
    }
    const path = this.#placeholders(endpoint.replace(/^\/+/, ''), context);
    const paginate = has(flags, 'paginate');
    const slurp = has(flags, 'slurp');
    const jq = one(flags, 'jq');
    const pages: unknown[] = [];
    let lastResponse: RestResponse = { body: null, status: 200 };

    if (path === 'graphql') {
      const query = String(fields.query ?? (body as Record<string, unknown> | undefined)?.query ?? '');
      const variables: Record<string, unknown> = { ...((body as Record<string, unknown> | undefined)?.variables as Record<string, unknown> | undefined) };
      for (const [key, value] of Object.entries(fields)) {
        if (key !== 'query' && key !== 'operationName') variables[key] = value;
      }
      for (;;) {
        const graph = new Graph(context);
        const response = executeGraphQL(query, variables, { mutation: () => graph.mutation(), query: () => graph.query() }, typeof fields.operationName === 'string' ? fields.operationName : undefined);
        lastResponse = { body: response, status: 200 };
        pages.push(response);
        if (response.errors !== undefined && response.errors.length > 0) break;
        if (!paginate) break;
        const pageInfo = findPageInfo(response.data);
        if (pageInfo === null || pageInfo.hasNextPage !== true) break;
        variables.endCursor = pageInfo.endCursor;
        context.state = context.refresh();
      }
      const errors = (lastResponse.body as { errors?: { message: string; path?: unknown; type?: string }[] }).errors;
      for (const error of errors ?? []) {
        if (error.type !== 'NOT_FOUND' && error.type !== 'FORBIDDEN' && error.type !== 'UNPROCESSABLE') {
          this.#gap({ graphql: error.message, path: error.path, type: error.type });
        }
      }
      this.#printApi(pages, { include: has(flags, 'include'), jq, silent: has(flags, 'silent'), slurp, status: 200 });
      if (errors !== undefined && errors.length > 0) {
        this.#output.err(`gh: ${errors.map(error => error.message).join('\n')}`);
        return 1;
      }
      return 0;
    }

    const method = (one(flags, 'method') ?? (Object.keys(fields).length > 0 || inputFile !== undefined ? 'POST' : 'GET')).toUpperCase();
    const [pathOnly = '', search = ''] = path.split('?');
    const query = new URLSearchParams(search);
    if (method === 'GET' || inputFile !== undefined) {
      for (const [key, value] of Object.entries(fields)) {
        if (Array.isArray(value)) value.forEach(item => query.append(`${key}[]`, String(item)));
        else query.set(key, String(value));
      }
    } else {
      body = { ...(body as object | undefined), ...fields };
    }
    for (;;) {
      lastResponse = serveRest(context, { body, headers, method, path: pathOnly, query: new URLSearchParams(query) });
      pages.push(lastResponse.body);
      if (lastResponse.status >= 400 || !paginate) break;
      const link = lastResponse.headers?.Link ?? '';
      const next = /<[^>]*\?([^>]*)>; rel="next"/.exec(link);
      if (next === null) break;
      for (const [key, value] of new URLSearchParams(next[1])) query.set(key, value);
      context.state = context.refresh();
    }
    this.#printApi(pages, {
      headers: lastResponse.headers,
      include: has(flags, 'include'),
      jq: lastResponse.status >= 400 ? undefined : jq,
      silent: has(flags, 'silent'),
      slurp,
      status: lastResponse.status,
    });
    if (lastResponse.status >= 400) {
      const message = (lastResponse.body as { message?: string } | null)?.message ?? 'error';
      if (message.startsWith('Not Found: the fake GitHub does not serve')) this.#gap({ rest: `${method} ${pathOnly}` });
      this.#output.err(`gh: ${message} (HTTP ${lastResponse.status})`);
      return 1;
    }
    return 0;
  }

  #assignField(fields: Record<string, unknown>, key: string, value: unknown): void {
    const array = /^(.+)\[\]$/.exec(key);
    if (array !== null) {
      const name = array[1] ?? key;
      const existing = fields[name];
      fields[name] = [...(Array.isArray(existing) ? existing : []), value];
      return;
    }
    const nested = /^([^[]+)\[([^\]]+)\]$/.exec(key);
    if (nested !== null) {
      const name = nested[1] ?? key;
      const existing = (fields[name] ?? {}) as Record<string, unknown>;
      fields[name] = { ...existing, [nested[2] ?? '']: value };
      return;
    }
    fields[key] = value;
  }

  #placeholders(value: string, context: RequestContext): string {
    return value
      .replaceAll('{owner}', context.state.repository.owner)
      .replaceAll('{repo}', context.state.repository.name)
      .replaceAll('{branch}', this.#currentBranch() ?? '');
  }

  #printApi(
    pages: readonly unknown[],
    options: { readonly headers?: Readonly<Record<string, string>>; readonly include: boolean; readonly jq: string | undefined; readonly silent: boolean; readonly slurp: boolean; readonly status: number },
  ): void {
    if (options.silent) return;
    if (options.include) {
      const scopes = this.#actor === Presenter ? 'repo, read:org, workflow' : 'repo';
      this.#output.out(`HTTP/2.0 ${options.status} ${options.status < 400 ? 'OK' : 'Error'}`);
      this.#output.out('Content-Type: application/json; charset=utf-8');
      this.#output.out(`X-Oauth-Scopes: ${scopes}`);
      for (const [name, value] of Object.entries(options.headers ?? {})) this.#output.out(`${name}: ${value}`);
      this.#output.out('');
    }
    const texts = options.slurp ? [JSON.stringify(pages)] : pages.map(page => (typeof page === 'string' ? page : JSON.stringify(page)));
    for (const text of texts) {
      if (text === '' || text === '""') continue;
      if (options.jq === undefined) {
        this.#output.stdout += text.endsWith('\n') ? text : `${text}\n`;
      } else {
        this.#output.stdout += runJq(options.jq, text);
      }
    }
  }

  #splitField(raw: string): [string, string] {
    const index = raw.indexOf('=');
    if (index === -1) throw new UsageError(`field "${raw}" requires a value separated by an '=' sign`);
    return [raw.slice(0, index), raw.slice(index + 1)];
  }

  #typedField(value: string, context: RequestContext): unknown {
    if (value === 'true') return true;
    if (value === 'false') return false;
    if (value === 'null') return null;
    if (/^-?\d+$/.test(value)) return Number(value);
    if (value.startsWith('@')) {
      const file = value.slice(1);
      return file === '-' ? (this.#invocation.input ?? '') : readFileSync(file, 'utf8');
    }
    return this.#placeholders(value, context);
  }

  // ---- gh pr ------------------------------------------------------------------------------------

  #pr(args: readonly string[]): number {
    const [sub, ...rest] = args;
    switch (sub) {
      case 'view':
        return this.#prView(rest);
      case 'list':
        return this.#prList(rest);
      case 'checks':
        return this.#prChecks(rest);
      case 'create':
        return this.#prCreate(rest);
      case 'merge':
        return this.#prMerge(rest);
      case 'edit':
        return this.#prEdit(rest);
      case 'ready':
        return this.#prReady(rest);
      case 'close':
      case 'reopen':
        return this.#prState(sub, rest);
      case 'comment':
        return this.#comment('pr', rest);
      case 'review':
        return this.#prReview(rest);
      case 'diff':
        return this.#prDiff(rest);
      case 'checkout':
        return this.#prCheckout(rest);
      default:
        return this.#unsupported(['pr', ...args]);
    }
  }

  #prView(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, { ...CommonFlags, comments: { alias: 'c', value: false } });
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err(
        positionals[0] === undefined ? `no pull requests found for branch "${this.#currentBranch() ?? ''}"` : `no pull requests found for branch "${positionals[0]}"`,
      );
      return 1;
    }
    return this.#printItem(context, issue, flags);
  }

  #prList(args: readonly string[]): number {
    const { flags } = parseFlags(args, {
      ...CommonFlags,
      app: { value: true },
      assignee: { alias: 'a', value: true },
      author: { alias: 'A', value: true },
      base: { alias: 'B', value: true },
      draft: { alias: 'd', value: false },
      head: { alias: 'H', value: true },
      label: { alias: 'l', value: true },
      limit: { alias: 'L', value: true },
      search: { alias: 'S', value: true },
      state: { alias: 's', value: true },
    });
    const context = this.#context();
    const state = one(flags, 'state') ?? 'open';
    const limit = Number(one(flags, 'limit') ?? '30');
    let pulls = context.state.issues.filter(issue => issue.pull !== undefined);
    pulls = pulls.filter(issue =>
      state === 'all' ? true : state === 'merged' ? issue.pull?.merged === true : state === 'closed' ? issue.state === 'closed' && issue.pull?.merged !== true : issue.state === state,
    );
    const base = one(flags, 'base');
    const head = one(flags, 'head');
    const author = one(flags, 'author');
    const labels = listOf(flags, 'label');
    if (base !== undefined) pulls = pulls.filter(issue => issue.pull?.base === base);
    if (head !== undefined) pulls = pulls.filter(issue => issue.pull?.head === head);
    if (author !== undefined) pulls = pulls.filter(issue => issue.author === (author === '@me' ? context.actor : author));
    if (labels.length > 0) pulls = pulls.filter(issue => labels.every(label => issue.labels.includes(label)));
    if (has(flags, 'draft')) pulls = pulls.filter(issue => issue.pull?.draft === true);
    const search = one(flags, 'search');
    if (search !== undefined) {
      const ids = new Set(searchIssuesOf(context, search).map(issue => issue.number));
      pulls = pulls.filter(issue => ids.has(issue.number));
    }
    pulls = [...pulls].sort((left, right) => right.number - left.number).slice(0, limit);
    return this.#printList(context, pulls, flags, issue => `${issue.number}\t${issue.title}\t${issue.pull?.head ?? ''}\t${issue.pull?.draft === true ? 'DRAFT' : issue.state.toUpperCase()}`);
  }

  #prChecks(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, {
      ...CommonFlags,
      'fail-fast': { value: false },
      interval: { alias: 'i', value: true },
      required: { value: false },
      watch: { value: false },
    });
    if (has(flags, 'watch')) {
      throw new UsageError('--watch runs only through the gh stand-in binary');
    }
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    const view = this.#github.view(context.state, issue);
    let statuses = latestStatusesOf(context.state, view.headSha);
    if (has(flags, 'required')) statuses = statuses.filter(status => context.state.settings.requiredChecks.includes(status.context));
    const json = one(flags, 'json');
    if (statuses.length === 0 && json === undefined) {
      this.#output.err(`no checks reported on the '${issue.pull?.head ?? ''}' branch`);
      return 1;
    }
    if (json !== undefined) {
      const names = json.split(',').map(name => name.trim()).filter(Boolean);
      const rows = statuses.map(status => {
        const all = checkJson(status);
        return Object.fromEntries(names.map(name => [name, all[name]]));
      });
      this.#emitJson(rows, one(flags, 'jq'));
    } else {
      for (const status of statuses) {
        this.#output.out(`${status.context}\t${bucketOf(status.state)}\t0\t${status.targetUrl ?? ''}\t${status.description}`);
      }
    }
    const buckets = statuses.map(status => bucketOf(status.state));
    if (buckets.includes('fail')) return 1;
    if (buckets.includes('pending')) return 8;
    return 0;
  }

  #prCreate(args: readonly string[]): number {
    const { flags } = parseFlags(args, {
      ...CommonFlags,
      assignee: { alias: 'a', value: true },
      base: { alias: 'B', value: true },
      body: { alias: 'b', value: true },
      'body-file': { alias: 'F', value: true },
      draft: { alias: 'd', value: false },
      'dry-run': { value: false },
      fill: { alias: 'f', value: false },
      'fill-first': { value: false },
      head: { alias: 'H', value: true },
      label: { alias: 'l', value: true },
      milestone: { alias: 'm', value: true },
      'no-maintainer-edit': { value: false },
      reviewer: { alias: 'r', value: true },
      title: { alias: 't', value: true },
    });
    const head = one(flags, 'head') ?? this.#currentBranch();
    if (head === null || head === undefined) throw new UsageError('could not determine the current branch');
    let title = one(flags, 'title');
    let body = this.#bodyOf(flags) ?? '';
    if (title === undefined && (has(flags, 'fill') || has(flags, 'fill-first'))) {
      const commit = this.#github.remote.commit(`refs/heads/${head}`);
      title = commit?.message.split('\n')[0];
      body = body === '' ? (commit?.message.split('\n').slice(2).join('\n') ?? '') : body;
    }
    if (title === undefined) throw new UsageError('must provide `--title` and `--body` (or `--fill`) when not running interactively');
    const created = this.#github.createPullRequest(this.#actor, { base: one(flags, 'base'), body, draft: has(flags, 'draft'), head, title });
    const labels = listOf(flags, 'label');
    if (labels.length > 0) this.#github.addLabels(this.#actor, created.number, labels);
    const reviewers = listOf(flags, 'reviewer');
    if (reviewers.length > 0) this.#github.requestReviewers(this.#actor, created.number, reviewers);
    this.#output.out(htmlUrlOf(this.#github.store.read(), `/pull/${created.number}`));
    return 0;
  }

  #prMerge(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, {
      ...CommonFlags,
      admin: { value: false },
      auto: { value: false },
      body: { alias: 'b', value: true },
      'body-file': { alias: 'F', value: true },
      'delete-branch': { alias: 'd', value: false },
      'disable-auto': { value: false },
      'match-head-commit': { value: true },
      merge: { alias: 'm', value: false },
      rebase: { alias: 'r', value: false },
      squash: { alias: 's', value: false },
      subject: { alias: 't', value: true },
    });
    if (has(flags, 'auto')) throw new UsageError('auto-merge is not available in the fake GitHub; merge once the checks pass');
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    const method = has(flags, 'squash') ? 'squash' : has(flags, 'rebase') ? 'rebase' : has(flags, 'merge') ? 'merge' : undefined;
    if (method === undefined) throw new UsageError('--merge, --rebase, or --squash required when not running interactively');
    const view = this.#github.view(context.state, issue);
    if (!has(flags, 'admin') && view.mergeStateStatus === 'BLOCKED') {
      this.#output.err(
        `X Pull request ${context.state.repository.owner}/${context.state.repository.name}#${issue.number} is not mergeable: the base branch policy prohibits the merge.\nTo have the pull request merged after all the requirements have been met, add the \`--auto\` flag.\nTo use administrator privileges to immediately merge the pull request, add the \`--admin\` flag.`,
      );
      return 1;
    }
    try {
      this.#github.merge(this.#actor, issue.number, {
        body: this.#bodyOf(flags),
        deleteBranch: has(flags, 'delete-branch'),
        method,
        sha: one(flags, 'match-head-commit'),
        title: one(flags, 'subject'),
      });
    } catch (error) {
      if (error instanceof FakeGitHubError) {
        this.#output.err(`X Pull request #${issue.number} is not mergeable: ${error.message}`);
        return 1;
      }
      throw error;
    }
    const verb = method === 'squash' ? 'Squashed and merged' : method === 'rebase' ? 'Rebased and merged' : 'Merged';
    this.#output.err(`✓ ${verb} pull request #${issue.number} (${issue.title})`);
    if (has(flags, 'delete-branch')) this.#output.err(`✓ Deleted remote branch ${issue.pull?.head ?? ''}`);
    return 0;
  }

  #prEdit(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, {
      ...CommonFlags,
      'add-assignee': { value: true },
      'add-label': { value: true },
      'add-reviewer': { value: true },
      base: { alias: 'B', value: true },
      body: { alias: 'b', value: true },
      'body-file': { alias: 'F', value: true },
      milestone: { alias: 'm', value: true },
      'remove-assignee': { value: true },
      'remove-label': { value: true },
      'remove-reviewer': { value: true },
      title: { alias: 't', value: true },
    });
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    this.#editItem(context, issue, flags);
    const add = listOf(flags, 'add-reviewer');
    if (add.length > 0) this.#github.requestReviewers(this.#actor, issue.number, add);
    const remove = listOf(flags, 'remove-reviewer');
    if (remove.length > 0) this.#github.requestReviewers(this.#actor, issue.number, remove, true);
    this.#output.out(htmlUrlOf(context.state, `/pull/${issue.number}`));
    return 0;
  }

  #prReady(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, { ...CommonFlags, undo: { value: false } });
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    this.#github.setDraft(this.#actor, issue.number, has(flags, 'undo'));
    this.#output.err(has(flags, 'undo') ? `✓ Pull request #${issue.number} is converted to "draft"` : `✓ Pull request #${issue.number} is marked as "ready for review"`);
    return 0;
  }

  #prState(sub: 'close' | 'reopen', args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, { ...CommonFlags, comment: { alias: 'c', value: true }, 'delete-branch': { alias: 'd', value: false } });
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    const comment = one(flags, 'comment');
    if (comment !== undefined) this.#github.createComment(this.#actor, issue.number, comment);
    this.#github.updateIssue(this.#actor, issue.number, { state: sub === 'close' ? 'closed' : 'open' });
    if (sub === 'close' && has(flags, 'delete-branch') && issue.pull !== undefined) this.#github.deleteBranch(this.#actor, issue.pull.head);
    this.#output.err(`✓ ${sub === 'close' ? 'Closed' : 'Reopened'} pull request #${issue.number} (${issue.title})`);
    return 0;
  }

  #prReview(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, {
      ...CommonFlags,
      approve: { alias: 'a', value: false },
      body: { alias: 'b', value: true },
      'body-file': { alias: 'F', value: true },
      comment: { alias: 'c', value: false },
      'request-changes': { alias: 'r', value: false },
    });
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    const event = has(flags, 'approve') ? 'APPROVE' : has(flags, 'request-changes') ? 'REQUEST_CHANGES' : has(flags, 'comment') ? 'COMMENT' : undefined;
    if (event === undefined) throw new UsageError('--approve, --request-changes, or --comment required when not running interactively');
    this.#github.createReview(this.#actor, issue.number, { body: this.#bodyOf(flags) ?? '', event });
    this.#output.err(`✓ Reviewed pull request #${issue.number}`);
    return 0;
  }

  #prDiff(args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, { ...CommonFlags, color: { value: true }, 'name-only': { value: false }, patch: { value: false } });
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    const view = this.#github.view(context.state, issue);
    if (view.baseSha === null) return 0;
    if (has(flags, 'name-only')) {
      for (const file of this.#github.remote.changedFiles(view.baseSha, view.headSha)) this.#output.out(file.path);
      return 0;
    }
    this.#output.stdout += this.#github.remote.diff(view.baseSha, view.headSha);
    return 0;
  }

  #prCheckout(args: readonly string[]): number {
    const { positionals } = parseFlags(args, { ...CommonFlags, branch: { alias: 'b', value: true }, detach: { value: false }, force: { alias: 'f', value: false } });
    const context = this.#context();
    const issue = this.#resolvePull(context, positionals[0]);
    if (issue?.pull === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    const head = issue.pull.head;
    const fetch = this.#git(['fetch', 'origin', `+refs/heads/${head}:refs/remotes/origin/${head}`]);
    const checkout = fetch.status === 0 ? this.#git(['checkout', '-B', head, '--track', `origin/${head}`]) : fetch;
    this.#output.err(checkout.stderr);
    return checkout.status;
  }

  // ---- gh issue -----------------------------------------------------------------------------------

  #issue(args: readonly string[]): number {
    const [sub, ...rest] = args;
    const context = this.#context();
    switch (sub) {
      case 'view': {
        const { flags, positionals } = parseFlags(rest, { ...CommonFlags, comments: { alias: 'c', value: false } });
        const issue = context.state.issues.find(item => item.number === numberFrom(positionals[0]));
        if (issue === undefined) {
          this.#output.err(`GraphQL: Could not resolve to an issue or pull request with the number of ${positionals[0] ?? ''}. (repository.issue)`);
          return 1;
        }
        return this.#printItem(context, issue, flags);
      }
      case 'list': {
        const { flags } = parseFlags(rest, {
          ...CommonFlags,
          assignee: { alias: 'a', value: true },
          author: { alias: 'A', value: true },
          label: { alias: 'l', value: true },
          limit: { alias: 'L', value: true },
          milestone: { alias: 'm', value: true },
          search: { alias: 'S', value: true },
          state: { alias: 's', value: true },
        });
        const state = one(flags, 'state') ?? 'open';
        const labels = listOf(flags, 'label');
        const milestone = one(flags, 'milestone');
        const author = one(flags, 'author');
        let issues = context.state.issues.filter(issue => issue.pull === undefined && (state === 'all' || issue.state === state));
        if (labels.length > 0) issues = issues.filter(issue => labels.every(label => issue.labels.includes(label)));
        if (author !== undefined) issues = issues.filter(issue => issue.author === (author === '@me' ? context.actor : author));
        if (milestone !== undefined) {
          const found = context.state.milestones.find(item => item.title === milestone || String(item.number) === milestone);
          issues = issues.filter(issue => issue.milestone === found?.number);
        }
        const search = one(flags, 'search');
        if (search !== undefined) {
          const ids = new Set(searchIssuesOf(context, search).map(issue => issue.number));
          issues = issues.filter(issue => ids.has(issue.number));
        }
        issues = [...issues].sort((left, right) => right.number - left.number).slice(0, Number(one(flags, 'limit') ?? '30'));
        return this.#printList(context, issues, flags, issue => `${issue.number}\t${issue.state.toUpperCase()}\t${issue.title}\t${issue.labels.join(', ')}`);
      }
      case 'create': {
        const { flags } = parseFlags(rest, {
          ...CommonFlags,
          assignee: { alias: 'a', value: true },
          body: { alias: 'b', value: true },
          'body-file': { alias: 'F', value: true },
          label: { alias: 'l', value: true },
          milestone: { alias: 'm', value: true },
          title: { alias: 't', value: true },
        });
        const title = one(flags, 'title');
        if (title === undefined) throw new UsageError('must provide `--title` and `--body` when not running interactively');
        const milestoneName = one(flags, 'milestone');
        const milestone = milestoneName === undefined ? null : (context.state.milestones.find(item => item.title === milestoneName || String(item.number) === milestoneName)?.number ?? null);
        const issue = this.#github.createIssue(this.#actor, { assignees: listOf(flags, 'assignee'), body: this.#bodyOf(flags) ?? '', labels: listOf(flags, 'label'), milestone, title });
        this.#output.out(htmlUrlOf(context.state, `/issues/${issue.number}`));
        return 0;
      }
      case 'edit': {
        const { flags, positionals } = parseFlags(rest, {
          ...CommonFlags,
          'add-assignee': { value: true },
          'add-label': { value: true },
          body: { alias: 'b', value: true },
          'body-file': { alias: 'F', value: true },
          milestone: { alias: 'm', value: true },
          'remove-assignee': { value: true },
          'remove-label': { value: true },
          title: { alias: 't', value: true },
        });
        const issue = this.#github.issue(context.state, numberFrom(positionals[0]));
        this.#editItem(context, issue, flags);
        this.#output.out(htmlUrlOf(context.state, `/issues/${issue.number}`));
        return 0;
      }
      case 'close':
      case 'reopen': {
        const { flags, positionals } = parseFlags(rest, { ...CommonFlags, comment: { alias: 'c', value: true }, reason: { alias: 'r', value: true } });
        const number = numberFrom(positionals[0]);
        const comment = one(flags, 'comment');
        if (comment !== undefined) this.#github.createComment(this.#actor, number, comment);
        const reason = one(flags, 'reason');
        this.#github.updateIssue(this.#actor, number, {
          state: sub === 'close' ? 'closed' : 'open',
          stateReason: reason === undefined ? undefined : reason.replaceAll(' ', '_').toLowerCase(),
        });
        this.#output.err(`✓ ${sub === 'close' ? 'Closed' : 'Reopened'} issue #${number}`);
        return 0;
      }
      case 'comment':
        return this.#comment('issue', rest);
      default:
        return this.#unsupported(['issue', ...args]);
    }
  }

  #comment(kind: 'issue' | 'pr', args: readonly string[]): number {
    const { flags, positionals } = parseFlags(args, {
      ...CommonFlags,
      body: { alias: 'b', value: true },
      'body-file': { alias: 'F', value: true },
      'edit-last': { value: false },
    });
    const context = this.#context();
    const issue = kind === 'pr' ? this.#resolvePull(context, positionals[0]) : context.state.issues.find(item => item.number === numberFrom(positionals[0]));
    if (issue === undefined) {
      this.#output.err('no pull requests found');
      return 1;
    }
    const body = this.#bodyOf(flags);
    if (body === undefined) throw new UsageError('--body or --body-file required when not running interactively');
    if (has(flags, 'edit-last')) {
      const last = context.state.comments.filter(comment => comment.issueNumber === issue.number && comment.author === this.#actor).at(-1);
      if (last === undefined) throw new UsageError('no comments found for current user');
      this.#github.updateComment(this.#actor, last.id, body);
      this.#output.out(htmlUrlOf(context.state, `/pull/${issue.number}#issuecomment-${last.id}`));
      return 0;
    }
    const comment = this.#github.createComment(this.#actor, issue.number, body);
    this.#output.out(htmlUrlOf(context.state, `/${kind === 'pr' ? 'pull' : 'issues'}/${issue.number}#issuecomment-${comment.id}`));
    return 0;
  }

  // ---- gh repo, auth, run, label, internal -----------------------------------------------------------

  #repo(args: readonly string[]): number {
    const [sub, ...rest] = args;
    if (sub !== 'view') return this.#unsupported(['repo', ...args]);
    const { flags } = parseFlags(rest, CommonFlags);
    const context = this.#context();
    const { owner, name, defaultBranch } = context.state.repository;
    const all: Record<string, unknown> = {
      defaultBranchRef: { name: defaultBranch },
      description: 'Larder, a pantry tracker (fake GitHub copy)',
      id: 'R_fake',
      isPrivate: false,
      name,
      nameWithOwner: `${owner}/${name}`,
      owner: { id: `U_${owner}`, login: owner },
      url: htmlUrlOf(context.state),
      viewerPermission: 'ADMIN',
      visibility: 'PUBLIC',
    };
    const json = one(flags, 'json');
    if (json === undefined) {
      this.#output.out(`name:\t${owner}/${name}\ndescription:\t${String(all.description)}`);
      return 0;
    }
    const names = json.split(',').map(field => field.trim());
    const unknown = names.filter(field => !(field in all));
    if (unknown.length > 0) return this.#unknownFields(unknown, Object.keys(all));
    this.#emitJson(Object.fromEntries(names.map(field => [field, all[field]])), one(flags, 'jq'));
    return 0;
  }

  #auth(args: readonly string[]): number {
    const [sub] = args;
    switch (sub) {
      case 'status':
        this.#output.out(`github.com\n  ✓ Logged in to github.com account ${this.#actor} (fake GitHub, no token)\n  - Active account: true\n  - Git operations protocol: ssh\n  - Token scopes: 'repo', 'workflow'`);
        return 0;
      case 'token':
        this.#output.out(`${FakeTokenPrefix}${this.#actor}`);
        return 0;
      case 'refresh':
      case 'login':
      case 'setup-git':
      case 'switch':
        this.#output.err(`The fake GitHub needs no login: gh auth ${sub} does nothing here.`);
        return 0;
      default:
        return this.#unsupported(['auth', ...args]);
    }
  }

  #run(args: readonly string[]): number {
    const [sub, ...rest] = args;
    if (sub === 'list') {
      const { flags } = parseFlags(rest, {
        ...CommonFlags,
        branch: { alias: 'b', value: true },
        commit: { alias: 'c', value: true },
        event: { alias: 'e', value: true },
        limit: { alias: 'L', value: true },
        status: { alias: 's', value: true },
        user: { alias: 'u', value: true },
        workflow: { alias: 'w', value: true },
      });
      if (one(flags, 'json') !== undefined) this.#emitJson([], one(flags, 'jq'));
      return 0;
    }
    this.#output.err(
      `GitHub Actions does not run in the fake GitHub: the simulated CI posts commit statuses, and \`gh pr checks <n>\` reads them (gh run ${sub ?? ''}).`,
    );
    return 1;
  }

  #label(args: readonly string[]): number {
    const [sub, ...rest] = args;
    const context = this.#context();
    if (sub === 'list') {
      const { flags } = parseFlags(rest, { ...CommonFlags, limit: { alias: 'L', value: true } });
      const json = one(flags, 'json');
      if (json !== undefined) {
        const names = json.split(',').map(field => field.trim());
        this.#emitJson(context.state.labels.map(label => Object.fromEntries(names.map(field => [field, (label as unknown as Record<string, unknown>)[field]]))), one(flags, 'jq'));
      } else {
        for (const label of context.state.labels) this.#output.out(`${label.name}\t${label.description}\t#${label.color}`);
      }
      return 0;
    }
    if (sub === 'create') {
      const { flags, positionals } = parseFlags(rest, { ...CommonFlags, color: { alias: 'c', value: true }, description: { alias: 'd', value: true }, force: { alias: 'f', value: false } });
      this.#github.createLabel(this.#actor, { color: one(flags, 'color'), description: one(flags, 'description'), name: positionals[0] ?? '' });
      return 0;
    }
    return this.#unsupported(['label', ...args]);
  }

  #internal(args: readonly string[]): number {
    if (args[0] === 'sync-pull-refs') {
      this.#github.read();
      return 0;
    }
    return this.#unsupported(['__fake', ...args]);
  }

  // ---- shared -------------------------------------------------------------------------------------

  #bodyOf(flags: Map<string, string[]>): string | undefined {
    const file = one(flags, 'body-file');
    if (file !== undefined) return file === '-' ? (this.#invocation.input ?? '') : readFileSync(file, 'utf8');
    return one(flags, 'body');
  }

  #currentBranch(): null | string {
    const result = this.#git(['branch', '--show-current']);
    const branch = result.stdout.trim();
    return result.status === 0 && branch !== '' ? branch : null;
  }

  #editItem(context: RequestContext, issue: FakeIssue, flags: Map<string, string[]>): void {
    const addLabels = listOf(flags, 'add-label');
    const removeLabels = listOf(flags, 'remove-label');
    const milestoneName = one(flags, 'milestone');
    const milestone =
      milestoneName === undefined ? undefined : milestoneName === '' ? null : (context.state.milestones.find(item => item.title === milestoneName || String(item.number) === milestoneName)?.number ?? null);
    this.#github.updateIssue(this.#actor, issue.number, {
      assignees:
        flags.has('add-assignee') || flags.has('remove-assignee')
          ? [...new Set([...issue.assignees, ...listOf(flags, 'add-assignee')])].filter(login => !listOf(flags, 'remove-assignee').includes(login))
          : undefined,
      base: one(flags, 'base'),
      body: this.#bodyOf(flags),
      labels: addLabels.length > 0 || removeLabels.length > 0 ? [...new Set([...issue.labels, ...addLabels])].filter(name => !removeLabels.includes(name)) : undefined,
      milestone,
      title: one(flags, 'title'),
    });
  }

  #emitJson(value: unknown, jq: string | undefined): void {
    const text = JSON.stringify(value);
    this.#output.stdout += jq === undefined ? `${text}\n` : runJq(jq, text);
  }

  #git(args: readonly string[]): GhResult {
    const ran = spawnSync('git', args, { cwd: this.#invocation.cwd, encoding: 'utf8', env: this.#invocation.env });
    return { status: ran.status ?? 1, stderr: ran.stderr, stdout: ran.stdout };
  }

  #log(root: string, args: readonly string[], status: number): void {
    try {
      mkdirSync(root, { recursive: true });
      appendFileSync(join(root, 'calls.log'), `${JSON.stringify({ actor: this.#actor, args, at: new Date().toISOString(), status })}\n`);
    } catch {
      // The log is a convenience; a call never fails for it.
    }
  }

  #passThrough(args: readonly string[]): number {
    const bin = fakePathsOf(fakeRootOf(this.#invocation.env)).binDirectory;
    const real = (this.#invocation.env.PATH ?? '')
      .split(delimiter)
      .filter(entry => entry !== bin && entry !== '')
      .map(entry => join(entry, 'gh'))
      .find(candidate => existsSync(candidate));
    if (real === undefined) {
      this.#output.err('the real gh is not on PATH');
      return 1;
    }
    const env = { ...this.#invocation.env };
    delete env.GH_TOKEN;
    delete env.GITHUB_TOKEN;
    const ran = spawnSync(real, args, { cwd: this.#invocation.cwd, encoding: 'utf8', env });
    this.#output.stdout += ran.stdout;
    this.#output.stderr += ran.stderr;
    return ran.status ?? 1;
  }

  #printItem(context: RequestContext, issue: FakeIssue, flags: Map<string, string[]>): number {
    const json = one(flags, 'json');
    if (json === undefined) {
      if (one(flags, 'jq') !== undefined) throw new UsageError('cannot use `--jq` without specifying `--json`');
      const kind = issue.pull === undefined ? 'issue' : 'pull request';
      this.#output.out(`title:\t${issue.title}\nstate:\t${issue.pull?.merged === true ? 'MERGED' : issue.state.toUpperCase()}\nauthor:\t${issue.author}\nlabels:\t${issue.labels.join(', ')}\nnumber:\t${issue.number}\nurl:\t${htmlUrlOf(context.state, `/${issue.pull === undefined ? 'issues' : 'pull'}/${issue.number}`)}\n${issue.pull === undefined ? '' : `base:\t${issue.pull.base}\nhead:\t${issue.pull.head}\ndraft:\t${String(issue.pull.draft)}\n`}--\n${issue.body}`);
      void kind;
      return 0;
    }
    const names = json.split(',').map(name => name.trim()).filter(Boolean);
    const picked = pickFields(context, issue, names);
    if ('unknown' in picked) return this.#unknownFields(picked.unknown, availableFields(context, issue));
    this.#emitJson(picked.value, one(flags, 'jq'));
    return 0;
  }

  #printList(context: RequestContext, items: readonly FakeIssue[], flags: Map<string, string[]>, line: (issue: FakeIssue) => string): number {
    const json = one(flags, 'json');
    if (json === undefined) {
      for (const issue of items) this.#output.out(line(issue));
      return 0;
    }
    const names = json.split(',').map(name => name.trim()).filter(Boolean);
    const rows: Record<string, unknown>[] = [];
    for (const issue of items) {
      const picked = pickFields(context, issue, names);
      if ('unknown' in picked) return this.#unknownFields(picked.unknown, availableFields(context, issue));
      rows.push(picked.value);
    }
    this.#emitJson(rows, one(flags, 'jq'));
    return 0;
  }

  #resolvePull(context: RequestContext, selector: string | undefined): FakeIssue | undefined {
    if (selector === undefined) {
      const branch = this.#currentBranch();
      return branch === null ? undefined : this.#github.pullByBranch(context.state, branch);
    }
    const number = /(?:^#?|\/pull\/)(\d+)$/.exec(selector)?.[1];
    if (number !== undefined) {
      const issue = context.state.issues.find(item => item.number === Number(number));
      if (issue?.pull === undefined) throw new FakeGitHubError(404, `GraphQL: Could not resolve to a PullRequest with the number of ${number}. (repository.pullRequest)`);
      return issue;
    }
    return this.#github.pullByBranch(context.state, selector.includes(':') ? (selector.split(':')[1] ?? selector) : selector);
  }

  #unknownFields(unknown: readonly string[], available: readonly string[]): number {
    this.#output.err(`Unknown JSON field: ${unknown.map(name => `"${name}"`).join(', ')}\nAvailable fields:\n${available.map(name => `  ${name}`).join('\n')}`);
    return 1;
  }

  #gap(detail: Readonly<Record<string, unknown>>): void {
    try {
      appendFileSync(join(fakeRootOf(this.#invocation.env), 'gaps.log'), `${JSON.stringify({ ...detail, at: new Date().toISOString() })}\n`);
    } catch {
      // As above.
    }
  }

  #unsupported(args: readonly string[]): number {
    this.#gap({ args });
    this.#output.err(`fake gh: \`gh ${args.join(' ')}\` is not implemented by the fake GitHub (see demo/fake-github/SURFACE.md). Nothing reached github.com.`);
    return 1;
  }
}

const numberFrom = (value: string | undefined): number => Number(/(\d+)$/.exec(value ?? '')?.[1] ?? Number.NaN);

const searchIssuesOf = (context: RequestContext, query: string): readonly FakeIssue[] =>
  context.state.issues.filter(issue => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.every(word => {
      if (word.startsWith('is:') || word.startsWith('sort:')) return true;
      if (word.startsWith('label:')) return issue.labels.map(label => label.toLowerCase()).includes(word.slice(6).replaceAll('"', ''));
      if (word.startsWith('author:')) return issue.author.toLowerCase() === word.slice(7);
      if (word.startsWith('head:')) return issue.pull?.head.toLowerCase() === word.slice(5);
      if (word.startsWith('base:')) return issue.pull?.base.toLowerCase() === word.slice(5);
      return `${issue.title} ${issue.body}`.toLowerCase().includes(word);
    });
  });

/**
 * Finds the first `pageInfo` in a GraphQL response, as `gh api graphql --paginate` does.
 */
const findPageInfo = (value: unknown): null | { readonly endCursor?: unknown; readonly hasNextPage?: unknown } => {
  if (value === null || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findPageInfo(item);
      if (found !== null) return found;
    }
    return null;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.pageInfo === 'object' && record.pageInfo !== null) return record.pageInfo as { endCursor?: unknown; hasNextPage?: unknown };
  for (const child of Object.values(record)) {
    const found = findPageInfo(child);
    if (found !== null) return found;
  }
  return null;
};

/**
 * Applies a `--jq` expression the way `gh` does: strings print raw, everything else as compact JSON.
 */
const runJq = (expression: string, json: string): string => {
  const ran = spawnSync('jq', ['-r', '-c', expression], { encoding: 'utf8', input: json });
  if (ran.status !== 0) {
    throw new UsageError(`failed to parse jq expression: ${ran.stderr.trim()}`);
  }
  return ran.stdout;
};

import { rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { query } from '@anthropic-ai/claude-agent-sdk';
import { DateTime } from 'luxon';

import type { LiveAccount } from './accounts.mts';
import type { Checkout } from './checkout.mts';
import type { Launch, SessionUsage } from './session.mts';
import type { SessionLevel } from './settings.mts';
import type { RunEventBody, RunLabel, RunReality, Source } from '../mission-control/src/events.ts';
import type { RunGitHubSnapshot } from '../recorder/model/index.mts';
import type { SimEvent } from '../sim/events.mts';
import type {
  Available,
  Developer,
  LeaveResult,
  Prompt,
  QueueItem,
  StandingOrder,
  SubmitResult,
  World,
} from '../sim/types.mts';

import { RunSurroundings } from '../recorder/model/index.mts';
import { Issues } from '../scenario/content.mts';

import { commitIdentityOf, LiveStartError } from './accounts.mts';
import {
  checkoutIn,
  LiveDirectory,
  packageEnvironmentIn,
  prepareCheckout,
  yarnFolderIn,
} from './checkout.mts';
import { Confinement } from './confinement.mts';
import { LiveBoard } from './github/board.mts';
import { GitHubProxy } from './github/proxy.mts';
import { Masker } from './mask.mts';
import { Notices } from './notices.mts';
import { SessionView } from './session-view.mts';
import { LiveSession } from './session.mts';
import { keptEnvironment, lockedIn, makeTemporaryFolder, temporaryFolderIn } from './settings.mts';

/**
 * Defines a run of real Claude sessions, driven the way a simulated one is.
 */
export interface LiveWorld extends World {
  /**
   * Why the run cannot go on, as a sentence to show, or null.
   */
  readonly problem: null | string;
  /**
   * Ends every session with everything it started. The world tells nothing after it.
   */
  stop(): Promise<void>;
  /**
   * What each developer's session has used, by developer.
   */
  readonly usage: Readonly<Record<string, SessionUsage>>;
}

export interface LiveWorldOptions {
  /**
   * The developers with their accounts, the presenter first.
   */
  accounts: readonly [LiveAccount, LiveAccount];
  environment: Readonly<Record<string, string | undefined>>;
  launch?: Launch;
  level: SessionLevel;
  /**
   * Ends what runs beside the sessions, once they have ended.
   */
  onStop?: () => Promise<void> | void;
  /**
   * How long between two reads of GitHub, in seconds.
   */
  pollSeconds?: number;
  /**
   * Starts making a developer's checkout ready.
   */
  prepare?: typeof prepareCheckout;
  /**
   * What of the run is real, which its log opens on.
   */
  reality: RunReality;
  repository: string;
  /**
   * GitHub's addresses, or those of the simulated one.
   */
  upstream: { api: string; git: string };
}

/**
 * Returns what a run is called by what of it is real. Only one with real sessions on real GitHub is
 * called live.
 */
export const runLabelOf = ({ agents, github }: RunReality): RunLabel => {
  const byAgents = {
    live: { real: 'LIVE RUN', simulated: 'REHEARSAL' },
    recorded: { real: 'SIMULATED RUN', simulated: 'SIMULATED RUN' },
    scripted: { real: 'SIMULATED RUN', simulated: 'SIMULATED RUN' },
  } as const satisfies Record<RunReality['agents'], Record<RunReality['github'], RunLabel>>;
  return byAgents[agents][github];
};

/**
 * Defines one developer of the run, from the moment it opens: the proxy their session reaches
 * GitHub through, and the session itself once they have said something.
 */
interface LiveDeveloper {
  account: LiveAccount;
  /**
   * Where the other developers' sessions keep what is theirs.
   */
  apart: readonly string[];
  checkout: Checkout;
  confinement: Confinement;
  environment: Readonly<Record<string, string>>;
  folders: readonly string[];
  proxy: GitHubProxy;
  session: LiveSession | null;
  /**
   * The temporary folder of their session.
   */
  temporary: string;
}

/**
 * Defines when the run's events are stamped from. It is the simulated run's start, so a screen
 * reads both the same way.
 */
const StartMs = Date.parse('2026-12-11T14:00:00.000Z');

const DefaultPollSeconds = 5;

const isOpen = ({ state }: RunGitHubSnapshot['issues'][number]): boolean => {
  switch (state) {
    case 'CLOSED':
      return false;
    case 'OPEN':
      return true;
  }
};

const IsYes = { always: true, no: false, once: true } as const;

const Unavailable = 'a live session is asked in words';

class LiveRun implements LiveWorld {
  public readonly finished = false;
  public readonly syncing = false;

  public get developers(): readonly Developer[] {
    return this.#options.accounts.map(({ login, name }) => ({ id: login, name, works: 'agents' }));
  }

  public get problem(): null | string {
    const ended = [...this.#developers.values()]
      .map(({ session }) => session?.problem ?? null)
      .find(problem => problem !== null);
    return this.#problem ?? ended ?? null;
  }

  public get repo(): string {
    return this.#options.repository;
  }

  public get time(): number {
    return (Date.now() - this.#started) / 1000;
  }

  public get usage(): Readonly<Record<string, SessionUsage>> {
    return Object.fromEntries(
      [...this.#developers].flatMap(([login, { session }]) =>
        session === null ? [] : [[login, session.usage]],
      ),
    );
  }
  readonly #board: LiveBoard;
  readonly #developers: ReadonlyMap<string, LiveDeveloper>;
  #events: SimEvent[] = [];
  readonly #masker: Masker;
  readonly #notices: Notices;
  readonly #options: LiveWorldOptions;
  #polling: NodeJS.Timeout | null = null;
  #problem: null | string = null;
  #seq = 0;
  #snapshot: RunGitHubSnapshot;
  readonly #started = Date.now();
  #stopped = false;

  private constructor(
    options: LiveWorldOptions,
    developers: ReadonlyMap<string, LiveDeveloper>,
    board: LiveBoard,
    opening: { changes: RunEventBody[]; snapshot: RunGitHubSnapshot },
  ) {
    this.#options = options;
    this.#developers = developers;
    this.#board = board;
    this.#snapshot = opening.snapshot;
    this.#notices = Notices.of(options.accounts);
    this.#notices.after(opening.snapshot, [], board);
    this.#masker = Masker.of(options.accounts.map(({ token }) => token));
    this.#open(opening.changes);
    process.on('exit', this.#kill);
    this.#poll();
  }

  public static async open(options: LiveWorldOptions): Promise<LiveWorld> {
    const developers = new Map<string, LiveDeveloper>();
    try {
      for (const account of options.accounts) {
        developers.set(account.login, await LiveRun.#ready(account, options));
      }
      const board = LiveBoard.of({
        api: options.upstream.api,
        repository: options.repository,
        surroundings: RunSurroundings.starting(DateTime.utc()),
        token: options.accounts[0].token,
      });
      return new LiveRun(
        options,
        developers,
        board,
        await board.read(new Date(StartMs).toISOString()),
      );
    } catch (error) {
      await Promise.all(
        [...developers.values()].map(async ({ confinement, proxy }) =>
          Promise.all([confinement.close(), proxy.close()]),
        ),
      );
      throw error instanceof LiveStartError
        ? error
        : new LiveStartError('GitHub could not be read. Check the connection and try again.', {
            cause: error,
          });
    }
  }

  /**
   * Readies one developer: their proxy now, and their checkout while the presenter reads the board.
   */
  static async #ready(
    account: LiveAccount,
    { accounts, environment, prepare = prepareCheckout, repository, upstream }: LiveWorldOptions,
  ): Promise<LiveDeveloper> {
    const identity = await commitIdentityOf(account, upstream.api);
    const directory = join(LiveDirectory, account.login);
    const proxy = await GitHubProxy.start({
      home: directory,
      repository,
      token: account.token,
      upstream,
    });
    const path = checkoutIn(directory, repository);
    const temporary = makeTemporaryFolder();
    const kept = keptEnvironment(environment);
    const own = {
      ...kept,
      ...proxy.environment,
      ...identity,
      ...temporaryFolderIn(temporary),
      ...packageEnvironmentIn(directory),
    };
    const apart = accounts
      .filter(({ login }) => login !== account.login)
      .map(({ login }) => join(LiveDirectory, login));
    const folders = [
      yarnFolderIn(directory),
      join(proxy.directory, 'cache'),
      temporary,
      '/tmp',
      '/private/tmp',
      tmpdir(),
      join(homedir(), '.claude', 'projects', path.replaceAll(/[^a-zA-Z0-9]/g, '-')),
    ];
    const confinement = await Confinement.start({
      apart,
      folders: [path, ...folders],
      home: directory,
      judgeEnvironment: kept,
      locked: lockedIn(path),
      sockets: [proxy.socket],
    });
    const checkout = prepare({
      confinement,
      directory,
      environment: own,
      repository,
    });
    // It is waited for where the session starts, and a failure is told there.
    checkout.ready.catch(() => undefined);
    return {
      account,
      apart,
      checkout,
      confinement,
      environment: own,
      folders,
      proxy,
      session: null,
      temporary,
    };
  }

  public addDeveloper(): Developer {
    throw new Error('A live run has its two developers and no more.');
  }

  public answer(promptId: string, choice: 'always' | 'no' | 'once', text = ''): void {
    for (const { session } of this.#developers.values()) {
      session?.answer(promptId, IsYes[choice], text);
    }
  }

  /**
   * Lists the open issues. A live session is asked for work in words, so nothing else is offered.
   */
  public available(): Available {
    return {
      actions: [],
      issues: this.#snapshot.issues
        .filter(isOpen)
        .map(issue => {
          const labels = issue.labels.nodes.map(({ name }) => name);
          const pr = this.#snapshot.pullRequests.find(({ closingIssuesReferences }) =>
            closingIssuesReferences.nodes.some(({ number }) => number === issue.number),
          );
          return {
            assignee: null,
            author: issue.author?.login ?? '',
            key: Issues.find(({ title }) => title === issue.title)?.key ?? null,
            labels,
            number: issue.number,
            owner: pr?.author?.login ?? null,
            pr: pr?.number ?? null,
            ready: labels.includes('ready'),
            state: 'open' as const,
            title: issue.title,
          };
        })
        .toSorted((one, other) => one.number - other.number),
      prs: [],
    };
  }

  public prompts(): Prompt[] {
    return [...this.#developers].flatMap(([developer, { session }]) =>
      (session?.questions ?? []).map(({ id, text }) => ({
        developer,
        id,
        text,
        would: { developer, do: 'standingOrder', on: false, order: 'fixCi' } as const,
      })),
    );
  }

  public queue(): QueueItem[] {
    return [];
  }

  public removeDeveloper(): LeaveResult {
    return { ok: false, reason: 'a live run keeps its two developers' };
  }

  public say(login: string, text: string): void {
    const developer = this.#developers.get(login);
    if (developer === undefined || this.#stopped) {
      return;
    }
    this.#notices.heard(login, text);
    developer.session ??= this.#start(developer);
    developer.session.say(text);
  }

  public setMode(): void {
    // A live run is always asked by the presenter.
  }

  public standingOrders(): StandingOrder[] {
    return [];
  }

  public async stop(): Promise<void> {
    if (this.#stopped) {
      return;
    }
    this.#stopped = true;
    if (this.#polling !== null) {
      clearTimeout(this.#polling);
    }
    await Promise.all(
      [...this.#developers.values()].map(async ({ confinement, proxy, session, temporary }) => {
        await session?.stop();
        await Promise.all([confinement.close(), proxy.close()]);
        rmSync(temporary, { force: true, recursive: true });
      }),
    );
    process.off('exit', this.#kill);
    await this.#options.onStop?.();
  }

  public submit(): SubmitResult {
    return { ok: false, reason: Unavailable };
  }

  /**
   * Hands over everything that has happened since the last call, however long ago it was.
   */
  public tick(): SimEvent[] {
    const events = this.#events;
    this.#events = [];
    return events;
  }

  /**
   * Ends every session at once, where this process is ending and nothing can be waited for.
   */
  readonly #kill = (): void => {
    for (const { session } of this.#developers.values()) {
      session?.kill();
    }
  };

  #open(changes: readonly RunEventBody[]): void {
    this.#tell('scenario', {
      agentCap: 24,
      developers: this.#options.accounts.map(({ login, name }) => ({ login, name })),
      kind: 'run.started',
      label: runLabelOf(this.#options.reality),
      product: 'larder',
      reality: this.#options.reality,
      repo: this.#options.repository,
      runDate: DateTime.local().toISODate(),
      scenario: 'live',
      session: 'live',
      teammate: this.#options.accounts[1].login,
      you: this.#options.accounts[0].login,
    });
    for (const { login, name } of this.#options.accounts) {
      for (const { body, source } of SessionView.of(
        { id: login, name },
        { checkout: '', model: this.#options.level.model },
      ).open()) {
        this.#tell(source, body);
      }
    }
    for (const body of changes) {
      this.#tell('github', body);
    }
  }

  #poll(): void {
    this.#polling = setTimeout(
      () => {
        void this.#readBoard();
      },
      (this.#options.pollSeconds ?? DefaultPollSeconds) * 1000,
    );
  }

  async #readBoard(): Promise<void> {
    try {
      const { changes, snapshot } = await this.#board.read(this.#stamp());
      this.#snapshot = snapshot;
      for (const body of changes) {
        this.#tell('github', body);
      }
      for (const { login, note, text } of this.#notices.after(snapshot, changes, this.#board)) {
        this.#developers.get(login)?.session?.notify(text, note);
      }
    } catch {
      // The next read makes up for one that failed: it tells what changed since the last good one.
    }
    if (!this.#stopped) {
      this.#poll();
    }
  }

  #stamp(): string {
    return new Date(StartMs + Math.round(this.time * 1000)).toISOString();
  }

  #start(developer: LiveDeveloper): LiveSession {
    return LiveSession.start({
      apart: developer.apart,
      checkout: developer.checkout,
      confinement: developer.confinement.environment,
      developer: { id: developer.account.login, name: developer.account.name },
      environment: developer.environment,
      folders: developer.folders,
      launch: this.#options.launch ?? query,
      level: this.#options.level,
      masker: this.#masker,
      onTold: told => {
        for (const { body, source } of told) {
          this.#tell(source, body);
        }
      },
      repository: this.#options.repository,
      // The presenter's own first review is the one a viewer follows into every reader.
      reviews:
        developer.account.login === this.#options.accounts[0].login ? 'first in full' : 'small',
      socket: developer.proxy.socket,
    });
  }

  #tell(source: Source, body: RunEventBody): void {
    if (this.#stopped) {
      return;
    }
    this.#seq += 1;
    this.#events.push({ ...body, at: this.#stamp(), seq: this.#seq, source });
  }
}

/**
 * Opens a live run over the accounts and the GitHub it is given. No session starts before its
 * developer has said something.
 */
export const openLiveRun = async (options: LiveWorldOptions): Promise<LiveWorld> =>
  LiveRun.open(options);

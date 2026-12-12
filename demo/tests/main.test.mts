import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { ScenarioEnvironment } from '../scenario/command/main.mts';

import { main } from '../scenario/command/main.mts';

import { BaseSha, FakeGit, FakeRepository, Peer, Presenter } from './fakes.mts';

const LineSchema = z.record(z.unknown());

describe('main', () => {
  let root: string;
  let repository: FakeRepository;
  let output: string[];
  let errors: string[];

  const environment = (overrides: Partial<ScenarioEnvironment> = {}): ScenarioEnvironment => ({
    checkoutRoot: root,
    git: new FakeGit(),
    github: repository.clientFor(Presenter),
    isSimulated: true,
    mainCheckoutRoot: root,
    now: () => new Date('2026-12-10T12:00:00Z'),
    peer: { skipReason: 'the token file is missing' },
    repository: { owner: 'presenter', repo: 'fool-demo' },
    secrets: [],
    tokenPresent: false,
    writeError: text => {
      errors.push(text);
    },
    writeOutput: text => {
      output.push(text);
    },
    ...overrides,
  });

  const parsedOutput = () => output.map(line => LineSchema.parse(JSON.parse(line)));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'scenario-main-'));
    repository = new FakeRepository();
    output = [];
    errors = [];
  });

  afterEach(() => {
    rmSync(root, { force: true, recursive: true });
  });

  it('writes JSON Lines only under --json and ends on the done line', () => {
    repository.tags.set('seed-base', BaseSha);

    const status = main(['seed', '--json'], environment());

    expect(status).toBe(0);
    expect(errors).toStrictEqual([]);
    expect(parsedOutput().at(0)).toStrictEqual({
      id: 'label:ready',
      kind: 'step',
      label: 'Creating the label: ready',
      state: 'started',
    });
    expect(parsedOutput().at(-1)).toMatchObject({ kind: 'done' });
  });

  it('reports the status a seed and a reset leave, just before the done line', () => {
    repository.tags.set('seed-base', BaseSha);

    main(['seed', '--json'], environment());
    const seeded = parsedOutput().at(-2);
    output.length = 0;
    main(['reset', '--json'], environment());
    const planned = parsedOutput().map(line => line.kind);
    output.length = 0;
    main(['reset', '--yes', '--json'], environment());

    expect(seeded).toMatchObject({ kind: 'status', seeded: true });
    expect(planned).toStrictEqual(['plan', 'done']);
    expect(parsedOutput().at(-2)).toMatchObject({ kind: 'status', seeded: false });
  });

  it("counts its own changes where GitHub's lists still show what was there before", () => {
    repository.tags.set('seed-base', BaseSha);

    const run = (command: readonly string[]) => {
      output.length = 0;
      const lagging = repository.clientFor(Presenter);
      const branches = [...repository.branches].map(([name, sha]) => ({ name, sha }));
      const issues = [...repository.issues];
      const pullRequests = [...repository.pullRequests];
      lagging.readBranches = () => ({ data: branches });
      lagging.readIssuesAndPullRequests = () => ({ data: issues });
      lagging.readPullRequests = () => ({ data: pullRequests });
      main(command, environment({ github: lagging }));
      return parsedOutput().at(-2);
    };

    const seeded = run(['seed', '--json']);
    repository.addPullRequest({ body: 'Closes #1', branch: 'feat/1-low-stock' });
    const reset = run(['reset', '--yes', '--json']);

    expect(seeded).toMatchObject({ issues: { closed: 0, open: 6 }, kind: 'status' });
    expect(reset).toMatchObject({
      branches: 0,
      issues: { closed: 6, open: 0 },
      kind: 'status',
      pullRequests: { closed: 1, open: 0 },
    });
  });

  it('ends on the failed line and exits 1 when the command fails', () => {
    const status = main(['seed', '--json'], environment());

    expect(status).toBe(1);
    expect(parsedOutput()).toStrictEqual([
      { error: 'The seed-base tag does not exist. Run mark-base first.', kind: 'failed' },
    ]);
  });

  it('reports an unknown command as a failed line under --json and exits 2', () => {
    const status = main(['start', '--json'], environment());

    expect(status).toBe(2);
    expect(parsedOutput()).toMatchObject([{ kind: 'failed' }]);
  });

  it('writes text a person reads without --json', () => {
    const status = main(['status'], environment());

    expect(status).toBe(0);
    expect(output.join('\n')).toContain('Seeded:            no');
    expect(output.at(-1)).toBe('The scenario is not seeded.');
  });

  it('lists each issue key with its number from the lock alone, before and after a seed', () => {
    repository.tags.set('seed-base', BaseSha);

    main(['issues', '--json'], environment());
    const before = parsedOutput();
    main(['seed', '--json'], environment());
    output.length = 0;
    main(['issues', '--json'], environment({ github: new FakeRepository().clientFor(Presenter) }));

    expect(before.at(0)).toMatchObject({ kind: 'issues', seeded: false });
    expect(parsedOutput().map(({ kind }) => kind)).toStrictEqual(['issues', 'done']);
    expect(parsedOutput().at(0)).toMatchObject({ seeded: true });
    expect(output.at(0)).toContain('"key":"low-stock-boundary","number":1,');
    expect(output.at(0)).toContain('"key":"grams-to-ounces","number":null,');
  });

  it('stops before the next step once the stop file exists, and fails at a chosen step', () => {
    repository.tags.set('seed-base', BaseSha);
    const stopFile = join(root, 'stop');
    writeFileSync(stopFile, '');

    expect(main(['seed', '--json', '--stop-file', stopFile], environment())).toBe(1);
    expect(parsedOutput()).toStrictEqual([
      {
        error: 'Stopped before it finished.',
        fix: 'Run it again when you are ready.',
        kind: 'failed',
      },
    ]);
    rmSync(stopFile);
    main(['reset', '--yes', '--json'], environment());
    output.length = 0;

    expect(main(['seed', '--json', '--fail-at', 'issue:reorder-case-size'], environment())).toBe(1);
    expect(parsedOutput().at(-2)).toMatchObject({ id: 'issue:reorder-case-size', state: 'failed' });
    expect(repository.issues.map(({ title }) => title)).toStrictEqual([
      'An item exactly at its threshold is not flagged for reorder',
    ]);
  });

  it('refuses to fail a step on real GitHub', () => {
    expect(
      main(['seed', '--json', '--fail-at', 'milestone'], environment({ isSimulated: false })),
    ).toBe(2);
    expect(repository.issues).toStrictEqual([]);
  });

  it('offers no command that answers as the teammate', () => {
    expect(main(['peer-respond', '--json'], environment())).toBe(2);
  });

  it('refuses a checkout whose origin is another repository', () => {
    const status = main(
      ['status', '--json'],
      environment({ repository: { owner: 'presenter', repo: 'elsewhere' } }),
    );

    expect(status).toBe(1);
    expect(parsedOutput()).toStrictEqual([
      { error: "This checkout's origin is not the fool-demo repository.", kind: 'failed' },
    ]);
  });

  it('strikes the teammate token from every line it writes', () => {
    repository.tags.set('seed-base', BaseSha);
    repository.collaborators.push(Peer.login);
    const leaking = repository.clientFor(Peer);

    main(
      ['seed', '--json'],
      environment({
        peer: {
          github: {
            ...leaking,
            createIssue: () => ({ error: new Error('rejected token-value-1234') }),
            readTokenScopes: () => leaking.readTokenScopes(),
            readViewer: () => leaking.readViewer(),
          },
        },
        secrets: ['token-value-1234'],
        tokenPresent: true,
      }),
    );

    expect(output.join('\n')).not.toContain('token-value-1234');
    expect(parsedOutput().at(-1)).toStrictEqual({
      error: 'rejected [redacted]',
      kind: 'failed',
    });
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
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
    git: new FakeGit(repository),
    github: repository.clientFor(Presenter),
    mainCheckoutRoot: root,
    now: () => new Date('2026-12-10T12:00:00Z'),
    patchesDirectory: '/patches',
    peer: { skipReason: 'the token file is missing' },
    repository: { owner: 'presenter', repo: 'fool-demo' },
    secrets: [],
    tokenPresent: false,
    wait: async () => {
      await Promise.resolve();
    },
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

  it('writes JSON Lines only under --json and ends on the done line', async () => {
    expect.hasAssertions();

    repository.tags.set('seed-base', BaseSha);

    const status = await main(['seed', '--json'], environment());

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

  it('reports the status a seed and a reset leave, just before the done line', async () => {
    expect.hasAssertions();

    repository.tags.set('seed-base', BaseSha);

    await main(['seed', '--json'], environment());
    const seeded = parsedOutput().at(-2);
    output.length = 0;
    await main(['reset', '--json'], environment());
    const planned = parsedOutput().map(line => line.kind);
    output.length = 0;
    await main(['reset', '--yes', '--json'], environment());

    expect(seeded).toMatchObject({ kind: 'status', seeded: true });
    expect(planned).toStrictEqual(['plan', 'done']);
    expect(parsedOutput().at(-2)).toMatchObject({ kind: 'status', seeded: false });
  });

  it('ends on the failed line and exits 1 when the command fails', async () => {
    expect.hasAssertions();

    const status = await main(['seed', '--json'], environment());

    expect(status).toBe(1);
    expect(parsedOutput()).toStrictEqual([
      { error: 'The seed-base tag does not exist. Run mark-base first.', kind: 'failed' },
    ]);
  });

  it('reports an unknown command as a failed line under --json and exits 2', async () => {
    expect.hasAssertions();

    const status = await main(['start', '--json'], environment());

    expect(status).toBe(2);
    expect(parsedOutput()).toMatchObject([{ kind: 'failed' }]);
  });

  it('writes text a person reads without --json', async () => {
    expect.hasAssertions();

    const status = await main(['status'], environment());

    expect(status).toBe(0);
    expect(output.join('\n')).toContain('Seeded:            no');
    expect(output.at(-1)).toBe('The scenario is not seeded.');
  });

  it('refuses a checkout whose origin is another repository', async () => {
    expect.hasAssertions();

    const status = await main(
      ['status', '--json'],
      environment({ repository: { owner: 'presenter', repo: 'elsewhere' } }),
    );

    expect(status).toBe(1);
    expect(parsedOutput()).toStrictEqual([
      { error: "This checkout's origin is not the fool-demo repository.", kind: 'failed' },
    ]);
  });

  it('strikes the teammate token from every line it writes', async () => {
    expect.hasAssertions();

    repository.tags.set('seed-base', BaseSha);
    repository.collaborators.push(Peer.login);
    const leaking = repository.clientFor(Peer);

    await main(
      ['seed', '--json'],
      environment({
        peer: {
          github: {
            ...leaking,
            createIssue: () => ({ error: new Error('rejected token-value-1234') }),
            readTokenScopes: () => leaking.readTokenScopes(),
            readViewer: () => leaking.readViewer(),
          },
          token: 'token-value-1234',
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

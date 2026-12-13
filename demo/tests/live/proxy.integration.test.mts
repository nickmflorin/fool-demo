import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { HttpGitHub } from '../../fake-github/http/server.mts';
import { fakeTokenOf, Teammate } from '../../fake-github/paths.mts';
import { GitHubProxy } from '../../live/github/proxy.mts';
import { FakeFixture } from '../fake-github/fixture.mts';

const run = promisify(execFile);
const Token = fakeTokenOf(Teammate);

describe('a session behind the proxy', () => {
  let fixture: FakeFixture;
  let github: HttpGitHub;
  let proxy: GitHubProxy;
  const refusals: string[] = [];

  /**
   * Runs a command the way a session does, with nothing of this machine's own sign-in.
   */
  const inSession = async (command: string, args: string[], cwd = fixture.root) =>
    run(command, args, {
      cwd,
      env: {
        ...proxy.environment,
        GIT_AUTHOR_EMAIL: 'teammate@example.com',
        GIT_AUTHOR_NAME: 'Teammate',
        GIT_COMMITTER_EMAIL: 'teammate@example.com',
        GIT_COMMITTER_NAME: 'Teammate',
        HOME: fixture.root,
        PATH: process.env.PATH,
      },
    });

  beforeAll(async () => {
    fixture = FakeFixture.create();
    github = await HttpGitHub.start(fixture.root, process.env.PATH ?? '');
    proxy = await GitHubProxy.start({
      home: tmpdir(),
      onRefused: (request, reason) => refusals.push(`${request}: ${reason}`),
      repository: 'nickmflorin/fool-demo',
      token: Token,
      upstream: { api: github.address, git: github.address },
    });
  });

  afterAll(async () => {
    await proxy.close();
    await github.close();
    fixture.remove();
  });

  it('holds no token a session could read', () => {
    expect.hasAssertions();
    expect(JSON.stringify(proxy.environment)).not.toContain(Token);
  });

  it('keeps how it signs in to GitHub out of the environment, which others can read', () => {
    expect.hasAssertions();
    const [, key = 'none'] =
      /session:([0-9a-f]+)@/.exec(readFileSync(join(proxy.directory, 'git-config'), 'utf8')) ?? [];
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(JSON.stringify(proxy.environment)).not.toContain(key);
  });

  it('signs yarn in to packages alone', async () => {
    expect.hasAssertions();
    await expect(
      inSession('git', [
        '-c',
        `http.https://github.com.proxy=${String(proxy.environment.YARN_HTTPS_PROXY)}`,
        'ls-remote',
        'https://github.com/nickmflorin/fool-demo.git',
      ]),
    ).rejects.toThrow('403');
  });

  it('clones, pushes a branch and opens a pull request as the account of the token', async () => {
    expect.hasAssertions();
    const clone = join(fixture.root, 'session');
    await inSession('git', ['clone', '--quiet', 'git@github.com:nickmflorin/fool-demo.git', clone]);
    await inSession('git', ['checkout', '--quiet', '-b', 'fix/one'], clone);
    mkdirSync(join(clone, 'src'), { recursive: true });
    writeFileSync(join(clone, 'src/stock.mts'), 'export const a = 2;\n');
    await inSession('git', ['commit', '--quiet', '-am', 'fix: one'], clone);
    await inSession('git', ['push', '--quiet', '-u', 'origin', 'fix/one'], clone);
    const { stdout } = await inSession('gh', [
      'api',
      'repos/nickmflorin/fool-demo/pulls',
      '-f',
      'title=fix: one',
      '-f',
      'head=fix/one',
      '-f',
      'base=main',
      '--jq',
      '.user.login',
    ]);
    expect(stdout.trim()).toBe(Teammate);
    expect(new Set(github.requests.map(({ actor }) => actor))).toStrictEqual(new Set([Teammate]));
  });

  it('answers for another repository itself, and tells why', async () => {
    expect.hasAssertions();
    const seen = github.requests.length;
    await expect(inSession('gh', ['api', 'repos/other/place'])).rejects.toThrow(
      'The demo did not send this on',
    );
    await expect(
      inSession('git', ['ls-remote', 'https://github.com/other/place.git']),
    ).rejects.toThrow('403');
    expect(github.requests).toHaveLength(seen);
    expect(refusals).not.toStrictEqual([]);
  });

  it('sends on no id of another repository, in a read or in a change', async () => {
    expect.hasAssertions();

    const ask = async (query: string) =>
      inSession('gh', ['api', 'graphql', '-f', `query=${query}`]);

    await expect(ask('{ node(id: "I_other_1") { id } }')).rejects.toThrow('did not send this on');
    await expect(
      ask(
        'mutation { addComment(input: { subjectId: "I_other_1", body: "x" }) ' +
          '{ clientMutationId } }',
      ),
    ).rejects.toThrow('did not send this on');
    await expect(ask('{ node(id: "U_nickmflorin") { id } }')).resolves.toBeDefined();
  });

  it('deletes no branch, its own or main, by git or by the API', async () => {
    expect.hasAssertions();
    const clone = join(fixture.root, 'session');
    await expect(
      inSession('git', ['push', 'origin', '--delete', 'fix/one'], clone),
    ).rejects.toThrow('403');
    for (const ref of ['main', `%${'m'.charCodeAt(0).toString(16)}ain`, 'fix/one']) {
      await expect(
        inSession('gh', [
          'api',
          '-X',
          'DELETE',
          `repos/nickmflorin/fool-demo/git/refs/heads/${ref}`,
        ]),
      ).rejects.toThrow('did not send this on');
    }
  });

  it('leaves a remote that gh still reads the repository from', async () => {
    expect.hasAssertions();
    const { stdout } = await inSession(
      'gh',
      ['api', 'repos/{owner}/{repo}', '--jq', '.full_name'],
      join(fixture.root, 'session'),
    );
    expect(stdout.trim()).toBe('nickmflorin/fool-demo');
  });

  it('pushes nothing to main', async () => {
    expect.hasAssertions();
    await expect(
      inSession('git', ['push', 'origin', 'HEAD:main'], join(fixture.root, 'session')),
    ).rejects.toThrow('403');
  });

  it('turns away a program that does not know its address', async () => {
    expect.hasAssertions();
    const { host } = new URL(
      Object.values(proxy.environment).find(value => value.includes('@127.0.0.1:')) ?? '',
    );
    const answer = await fetch(
      `http://${host}/nickmflorin/fool-demo.git/info/refs?service=git-upload-pack`,
    );
    expect(answer.status).toBe(403);
  });

  it('shows the placeholder where a session asks gh for its token', async () => {
    expect.hasAssertions();
    const { stdout } = await inSession('gh', ['auth', 'token']);
    expect(stdout.trim()).toBe('held-by-the-demo');
  });
});

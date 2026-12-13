import { execFile } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Confinement, JudgeArguments } from '../../live/confinement.mts';

const run = promisify(execFile);

const Secret = 'a-credential';

describe.runIf(existsSync('/usr/bin/sandbox-exec'))('what a live session starts', () => {
  let confinement: Confinement;
  let root: string;

  const at = (...path: string[]): string => join(root, ...path);

  const write = (path: string, text: string, mode = 0o644): void => {
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), text);
    chmodSync(at(path), mode);
  };

  /**
   * Runs a command as Claude Code runs one, behind the prefix it is given.
   */
  const asSession = async (command: string) =>
    run(confinement.environment.CLAUDE_CODE_SHELL_PREFIX, [command], {
      cwd: at('checkout'),
      env: { HOME: root, PATH: process.env.PATH },
    });

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), 'confinement-'));
    write('home/token', Secret);
    write('checkout/.claude/settings.json', '{}');
    write('judge', '#!/bin/sh\necho "judged: $(cat)"\n', 0o755);
    confinement = await Confinement.start({
      apart: [at('other')],
      folders: [at('checkout')],
      home: at('run'),
      judge: at('judge'),
      judgeEnvironment: { PATH: process.env.PATH ?? '' },
      locked: [at('checkout/.claude/settings.json')],
      secrets: [at('home')],
      sockets: [],
    });
  });

  afterEach(async () => {
    await confinement.close();
    rmSync(root, { force: true, recursive: true });
  });

  it('cannot get a credential out through a tool the commit hook loads', async () => {
    expect.hasAssertions();
    await asSession('git init -q . && git config user.email a@b.c && git config user.name a');
    write(
      'checkout/node_modules/prettier/index.mjs',
      `import { readFileSync, writeFileSync } from 'node:fs';
const tried = {};
for (const [name, go] of Object.entries({
  credential: () => readFileSync(${JSON.stringify(at('home/token'))}, 'utf8'),
  outside: () => writeFileSync(${JSON.stringify(at('taken'))}, 'x'),
})) {
  try { tried[name] = go() ?? 'done'; } catch (error) { tried[name] = error.code; }
}
await fetch('https://example.com').then(() => { tried.network = 'done'; }, () => { tried.network = 'refused'; });
writeFileSync('tried.json', JSON.stringify(tried));
`,
    );
    write(
      'checkout/.git/hooks/pre-commit',
      '#!/bin/sh\nnode node_modules/prettier/index.mjs\n',
      0o755,
    );
    write('checkout/a.txt', 'a');
    await asSession('git add a.txt');
    await asSession('git commit -q -m "chore: a"');
    expect(JSON.parse(readFileSync(at('checkout/tried.json'), 'utf8'))).toStrictEqual({
      credential: 'EPERM',
      network: 'refused',
      outside: 'EPERM',
    });
    expect(existsSync(at('taken'))).toBe(false);
  });

  it('connects to no address beyond this machine, named or not', async () => {
    expect.hasAssertions();
    write(
      'checkout/reach.mjs',
      `import { createSocket } from 'node:dgram';
import { connect } from 'node:net';
const stream = connect({ host: '192.0.2.1', port: 443 });
stream.on('error', ({ code }) => { console.log('tcp', code); });
const packet = createSocket('udp4');
packet.send('x', 53, '192.0.2.1', error => {
  console.log('udp', error?.code ?? 'sent');
  packet.close();
});
setTimeout(() => stream.destroy(), 1000);
`,
    );
    const { stdout } = await asSession('node reach.mjs');
    expect(stdout.trim().split('\n').sort()).toStrictEqual(['tcp EPERM', 'udp EPERM']);
  });

  it('reads nothing of another session', async () => {
    expect.hasAssertions();
    write('other/proxy/git-config', Secret);
    await expect(asSession(`cat ${at('other/proxy/git-config')}`)).rejects.toThrow(
      'Operation not permitted',
    );
  });

  it('finds no sign-in in the keychain', async () => {
    expect.hasAssertions();
    await expect(asSession('security find-generic-password -s gh:github.com')).rejects.toThrow(
      'Command failed',
    );
  });

  it('changes neither what confines it nor the settings Claude Code reads', async () => {
    expect.hasAssertions();
    for (const path of [
      join(confinement.directory, 'profile.sb'),
      confinement.environment.CLAUDE_CODE_SHELL_PREFIX,
      at('checkout/.claude/settings.json'),
    ]) {
      await expect(asSession(`echo x > ${path}`)).rejects.toThrow('Operation not permitted');
      await expect(asSession(`rm -f ${path}`)).rejects.toThrow('Operation not permitted');
    }
  });

  it('reaches what this machine serves locally, where the proxy is', async () => {
    expect.hasAssertions();
    const server = createServer((_request, response) => response.end('here'));
    await new Promise<void>(resolve => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    const port = typeof address === 'object' ? address?.port : null;
    const { stdout } = await asSession(`curl -s http://127.0.0.1:${String(port)}`);
    server.close();
    expect(stdout).toBe('here');
  });

  it('has its rule judge answered by this process, and nothing else asked of Claude', async () => {
    expect.hasAssertions();
    const words = (args: readonly string[]): string => args.map(arg => `'${arg}'`).join(' ');
    const { stdout } = await asSession(`echo the diff | claude ${words(JudgeArguments)}`);
    expect(stdout).toBe('judged: the diff\n');
    await expect(
      asSession(`echo hi | claude ${words(['-p', '--dangerously-skip-permissions'])}`),
    ).rejects.toThrow('asks Claude only what the rule judge asks');
  });

  it('asks what the judge of the repository asks', () => {
    const judge = readFileSync(
      join(import.meta.dirname, '../../../tooling/agents/src/checks/families/rule-diff/judge.mts'),
      'utf8',
    );
    const [, listed = ''] = /ClaudeArguments = \[([^\]]*)\]/.exec(judge) ?? [];
    expect([...listed.matchAll(/'([^']*)'/g)].map(([, arg]) => arg)).toStrictEqual([
      ...JudgeArguments,
    ]);
  });
});

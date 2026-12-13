import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { z } from 'zod';

import type { Server, Socket } from 'node:net';

import { realPathOf } from './guard.mts';

const run = promisify(execFile);

/**
 * Defines the files under the home directory that hold credentials, which nothing a session starts
 * may read.
 */
export const Credentials = [
  '.aws',
  '.claude.json',
  '.claude/.credentials.json',
  '.config/fool-demo',
  '.config/gh',
  '.docker',
  '.git-credentials',
  '.gnupg',
  '.netrc',
  '.npmrc',
  '.ssh',
  'Library/Keychains',
] as const satisfies readonly string[];

/**
 * Defines the arguments the repository's rule judge runs Claude with: one question to the smallest
 * model, with no tools. It is the one thing a session's hooks may ask of this machine's sign-in.
 */
export const JudgeArguments = [
  '-p',
  '--output-format',
  'json',
  '--model',
  'haiku',
  '--safe-mode',
  '--no-session-persistence',
  '--tools',
  '',
] as const satisfies readonly string[];

/**
 * Defines the system services a command may reach. The keychain, the launcher of applications and
 * every other service that could act for it are not among them.
 */
// cspell:ignore logd lsopen xcrun -- names of the system's own.
const Services = [
  'com.apple.bsd.dirhelper',
  'com.apple.logd',
  'com.apple.system.notification_center',
  'com.apple.system.opendirectoryd.libinfo',
  'com.apple.trustd',
  'com.apple.trustd.agent',
] as const satisfies readonly string[];

const LargestQuestion = 1024 * 1024;

/**
 * Defines how many questions one session's hooks may put to the judge, several times what a long
 * run asks.
 */
const MostQuestions = 300;

const QuestionSchema = z.object({ args: z.array(z.string()), input: z.string() });

export interface ConfinementOptions {
  /**
   * The folders of other sessions, which hold how they sign in to their proxies. None may be read.
   */
  apart: readonly string[];
  /**
   * The folders a session's commands write to.
   */
  folders: readonly string[];
  /**
   * The folder its own is made in.
   */
  home: string;
  /**
   * The program that answers the judge.
   *
   * @default 'claude'
   */
  judge?: string;
  /**
   * The environment the judge runs in, which is this machine's own and holds no token.
   */
  judgeEnvironment: Readonly<Record<string, string>>;
  /**
   * The files and folders no command may change, inside the folders above.
   */
  locked: readonly string[];
  /**
   * The folders and files no command may read.
   *
   * @default Credentials
   */
  secrets?: readonly string[];
  /**
   * The sockets a command may reach.
   */
  sockets: readonly string[];
}

const quoted = (text: string): string => JSON.stringify(text);

const profileOf = ({
  folders,
  locked,
  secrets,
  sockets,
}: Pick<ConfinementOptions, 'folders' | 'locked' | 'sockets'> & {
  secrets: readonly string[];
}): string => {
  const among = (paths: readonly string[]): string =>
    paths.map(path => `(subpath ${quoted(realPathOf(path))})`).join(' ');
  return [
    '(version 1)',
    '(allow default)',
    '(deny appleevent-send)',
    '(deny job-creation)',
    '(deny lsopen)',
    '(deny mach-lookup)',
    `(allow mach-lookup ${Services.map(name => `(global-name ${quoted(name)})`).join(' ')})`,
    '(deny network*)',
    /* On an outbound connection a local address matches before one is chosen, so it is allowed only
       where this machine listens. */
    '(allow network-bind (local ip "localhost:*"))',
    '(allow network-inbound (local ip "localhost:*"))',
    '(allow network-outbound (remote ip "localhost:*"))',
    `(allow network* ${among(sockets)})`,
    '(deny file-write*)',
    `(allow file-write* ${among([...folders, '/dev'])})`,
    `(deny file-write* ${among(locked)})`,
    `(deny file-read* ${among(secrets)})`,
    '',
  ].join('\n');
};

/**
 * Returns the script Claude Code puts before every command it runs, its hooks included. Inside
 * Claude Code's own sandbox a second one cannot start and is not needed. Outside it one always
 * can, so nothing a session does makes this step aside.
 */
const wrapperOf = (profile: string, bin: string): string => `#!/bin/sh
if /usr/bin/sandbox-exec -p '(version 1)(allow default)' /usr/bin/true 2>/dev/null; then
  PATH=${quoted(bin)}:"$PATH" exec /usr/bin/sandbox-exec -f ${quoted(profile)} /bin/sh -c "$1"
fi
exec /bin/sh -c "$1"
`;

/**
 * Returns the `claude` a session's hooks find first. It hands the judge's question to this process
 * and runs anything else as it is, without a sign-in.
 */
const standInOf = (socket: string, bin: string): string => `#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { connect } = require('node:net');
const args = process.argv.slice(2);
if (args[0] === '-p') {
  const line = connect({ allowHalfOpen: true, path: ${quoted(socket)} });
  let said = '';
  line.setEncoding('utf8');
  line.on('data', part => { said += part; });
  line.on('error', () => { process.exitCode = 1; });
  line.on('end', () => {
    const { status, stderr, stdout } = JSON.parse(said);
    process.stdout.write(stdout);
    process.stderr.write(stderr);
    process.exitCode = status;
  });
  line.end(JSON.stringify({ args, input: readFileSync(0, 'utf8') }));
} else {
  const PATH = process.env.PATH.split(':').filter(part => part !== ${quoted(bin)}).join(':');
  const ran = spawnSync('claude', args, { env: { ...process.env, PATH }, stdio: 'inherit' });
  process.exitCode = ran.status ?? 1;
}
`;

/**
 * Returns the git behind Apple's stand-in for it. Confined, the stand-in searches for git anew at
 * each call, and gives what git starts another temporary folder.
 */
const realGit = async (): Promise<string> => {
  try {
    return (await run('/usr/bin/xcrun', ['--find', 'git'])).stdout.trim();
  } catch {
    return '/usr/bin/git';
  }
};

/**
 * Keeps everything a session starts away from this machine's credentials and from the network,
 * the hooks of Claude Code and of git among them. They load the repository's own code, which a
 * session may change, so what they may reach is what the session may.
 */
export class Confinement {
  /**
   * A folder no session can write to, which goes when the confinement closes.
   */
  public readonly directory: string;

  /**
   * The environment that has Claude Code run every command and every hook confined.
   */
  public get environment(): { CLAUDE_CODE_SHELL_PREFIX: string } {
    return { CLAUDE_CODE_SHELL_PREFIX: this.#path('confined') };
  }

  readonly #judge: Server;
  readonly #options: ConfinementOptions;
  #questions = 0;

  private constructor(options: ConfinementOptions) {
    this.#options = options;
    mkdirSync(options.home, { recursive: true });
    this.directory = mkdtempSync(join(options.home, 'run-'));
    this.#judge = createServer({ allowHalfOpen: true }, socket => {
      this.#answer(socket);
    });
  }

  public static async start(options: ConfinementOptions): Promise<Confinement> {
    const confinement = new Confinement(options);
    const bin = confinement.#path('bin');
    const socket = confinement.#path('judge.sock');
    mkdirSync(bin);
    mkdirSync(confinement.#path('judging'));
    confinement.#judge.listen(socket);
    await once(confinement.#judge, 'listening');
    for (const [name, closed] of [
      ['profile.sb', [...options.locked, confinement.directory]],
      ['preparing.sb', [confinement.directory]],
    ] as const) {
      writeFileSync(
        confinement.#path(name),
        profileOf({
          folders: options.folders,
          locked: closed,
          secrets: [
            ...(options.secrets ?? Credentials.map(path => join(homedir(), path))),
            ...options.apart,
          ],
          sockets: [...options.sockets, socket],
        }),
      );
    }
    for (const [path, text] of [
      [confinement.#path('confined'), wrapperOf(confinement.#path('profile.sb'), bin)],
      [join(bin, 'claude'), standInOf(socket, bin)],
      [join(bin, 'git'), `#!/bin/sh\nexec ${quoted(await realGit())} "$@"\n`],
    ] as const) {
      writeFileSync(path, text);
      chmodSync(path, 0o755);
    }
    return confinement;
  }

  public async close(): Promise<void> {
    this.#judge.close();
    await once(this.#judge, 'close');
    rmSync(this.directory, { force: true, recursive: true });
  }

  /**
   * Runs a command of this process where an earlier session has worked, confined as that session
   * was: what it left there may run with it. The locked files are open to it, so a checkout can be
   * put back.
   */
  public async run(
    command: string,
    args: readonly string[],
    options: { cwd?: string; env: Readonly<Record<string, string>> },
  ): Promise<string> {
    const { stdout } = await run(
      '/usr/bin/sandbox-exec',
      ['-f', this.#path('preparing.sb'), command, ...args],
      {
        ...options,
        env: { ...options.env, PATH: `${this.#path('bin')}:${String(options.env.PATH)}` },
        maxBuffer: 64 * 1024 * 1024,
      },
    );
    return stdout;
  }

  #answer(socket: Socket): void {
    let said = '';
    socket.setEncoding('utf8');
    socket.on('error', () => undefined);
    socket.on('data', (part: string) => {
      said += part;
      if (said.length > LargestQuestion) {
        socket.destroy();
      }
    });
    socket.on('end', () => {
      this.#ask(said, socket);
    });
  }

  #ask(said: string, socket: Socket): void {
    const answer = (status: number, stdout: string, stderr: string): void => {
      socket.end(JSON.stringify({ status, stderr, stdout }));
    };

    let question: z.infer<typeof QuestionSchema>;
    try {
      question = QuestionSchema.parse(JSON.parse(said));
    } catch {
      answer(1, '', 'The question could not be read.');
      return;
    }
    this.#questions += 1;
    if (this.#questions > MostQuestions) {
      answer(1, '', 'The rule judge has been asked all it may be in one run.');
      return;
    }
    if (question.args.join('\0') !== JudgeArguments.join('\0')) {
      answer(1, '', 'A live session asks Claude only what the rule judge asks.');
      return;
    }
    const child = spawn(this.#options.judge ?? 'claude', [...JudgeArguments], {
      cwd: this.#path('judging'),
      env: { ...this.#options.judgeEnvironment },
      stdio: 'pipe',
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (part: Buffer) => {
      stdout += part.toString();
    });
    child.stderr.on('data', (part: Buffer) => {
      stderr += part.toString();
    });
    child.stdin.on('error', () => undefined);
    child.on('error', () => {
      answer(1, '', 'Claude could not be started.');
    });
    child.on('close', status => {
      answer(status ?? 1, stdout, stderr);
    });
    socket.on('close', () => {
      child.kill();
    });
    child.stdin.end(question.input);
  }

  #path(name: string): string {
    return join(this.directory, name);
  }
}

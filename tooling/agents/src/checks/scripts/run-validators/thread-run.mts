import { pathToFileURL } from 'node:url';
import { inspect } from 'node:util';
import { Worker } from 'node:worker_threads';

import type { Argv, CommandOutput, RunCommandAsync } from '@tooling/lib/processes';

export interface ValidatorProgram {
  readonly args: readonly string[];
  readonly entry: string;
}

export interface ValidatorThread {
  on(event: 'error', listener: (error: unknown) => void): unknown;
  on(event: 'exit', listener: (code: number) => void): unknown;
  readonly stderr: NodeJS.ReadableStream;
  readonly stdout: NodeJS.ReadableStream;
}

export type StartThread = (program: ValidatorProgram) => ValidatorThread;

export interface ThreadRunOptions {
  readonly programOf: (script: string) => null | ValidatorProgram;
  readonly spawn: RunCommandAsync;
  readonly start: StartThread;
}

interface ThreadStatusOptions {
  readonly exitCode: number;
  readonly failed: boolean;
}

const statusOf = ({ exitCode, failed }: ThreadStatusOptions): number => (failed ? 1 : exitCode);

export const startThread: StartThread = program =>
  new Worker(pathToFileURL(program.entry), {
    argv: [...program.args],
    stderr: true,
    stdout: true,
    workerData: program,
  });

export const outputOfThread = (thread: ValidatorThread): Promise<CommandOutput> =>
  new Promise(resolve => {
    let output = '';
    let exitCode: null | number = null;
    let ended = 0;
    let failed = false;

    const settle = (): void => {
      if (exitCode !== null && ended === 2) {
        resolve({ output, status: statusOf({ exitCode, failed }) });
      }
    };

    for (const stream of [thread.stdout, thread.stderr]) {
      stream.on('data', (chunk: Buffer | string) => {
        output += chunk.toString();
      });
      stream.on('end', () => {
        ended += 1;
        settle();
      });
    }
    thread.on('error', error => {
      output += `${inspect(error)}\n`;
      failed = true;
    });
    thread.on('exit', code => {
      exitCode = code;
      settle();
    });
  });

export const createThreadRun =
  ({ programOf, spawn, start }: ThreadRunOptions): RunCommandAsync =>
  (argv: Argv, cwd: string) => {
    const [command, ...rest] = argv;
    const script = rest.at(0);
    const program =
      command === 'yarn' && script !== undefined && rest.length === 1 ? programOf(script) : null;
    return program === null ? spawn(argv, cwd) : outputOfThread(start(program));
  };
